"""Host tests for the Git, installer, and image boundaries of native build."""

from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import plistlib
import shlex
import shutil
import signal
import subprocess
import sys
import tempfile
import time
from threading import Thread
from types import SimpleNamespace
import unittest
from unittest.mock import patch


ROOT = Path(__file__).resolve().parents[2]
HELPER = ROOT / "automation/native/verified.py"
PIN = ROOT / "automation/native/toolchain.json"
CONFIG = ROOT / "automation/native/bunfig.toml"
GIT = "/usr/bin/git"
HDIUTIL = "/usr/bin/hdiutil"
ENV = {"PATH": "/usr/bin:/bin:/usr/sbin:/sbin"}
PACKAGES = ("@playwright/test", "playwright", "playwright-core")
SPEC_PATH = "tests/web-pc/smoke/SM-0001-example.spec.ts"
HELPER_PATH = "tests/web-pc/fixtures/example.ts"


def load_host(helper=HELPER):
    spec = importlib.util.spec_from_file_location("verified_native_test", helper)
    host = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(host)
    return host


def digest(data):
    return hashlib.sha256(data).hexdigest()


def file_digest(path):
    result = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            result.update(block)
    return result.hexdigest()


def make_data(parent):
    data = parent / "data"
    (data / "auth").mkdir(parents=True)
    (data / "runs").mkdir()
    (data / "auth/marker").write_text("outside the image")
    return data


class HostBuildTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory(prefix="r7-t8-host-")
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name).resolve()
        self.repo = self.root / "repo"
        self.repo.mkdir()
        self.git("init", "--quiet")
        self.git("config", "user.name", "T8 Fixture")
        self.git("config", "user.email", "t8@example.invalid")
        self.data = make_data(self.root)
        self.store = self.root / "store"
        self.bun = self.root / "bun"
        self.bun.write_text("#!/bin/sh\nexit 99\n")
        self.bun.chmod(0o700)
        self.spec = b"import '../fixtures/example';\n"
        self.write(SPEC_PATH, self.spec)
        self.write(HELPER_PATH, b"export const value = 'A';\n")
        self.write("run-tests", b"#!/bin/sh\n")
        (self.repo / "run-tests").chmod(0o755)
        self.write("package.json", b"{}\n")
        self.write("bun.lock", b"original lock\n")
        self.write("automation/catalog/web-pc.json", json.dumps({
            "tests": [{"id": "SM-0001", "file": SPEC_PATH, "sourceSha256": digest(self.spec)}],
            "campaignTests": [],
        }).encode())
        self.images = []
        self.install_mutation = None
        self.mount_mutation = None
        self.attached_images = []
        self.detach_attempts = []
        self.mount = None

    def load(self):
        self.assertTrue(HELPER.is_file(), "build must reject or seal the candidate before publishing a receipt")
        spec = importlib.util.spec_from_file_location("verified_native_test", HELPER)
        host = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(host)
        self.host = host
        self.pin = json.loads(PIN.read_text())
        self.pin["bun"]["sha256"] = file_digest(self.bun)
        self.host_pin = self.root / "toolchain.json"
        self.host_pin.write_text(json.dumps(self.pin))
        self.write("automation/native/toolchain.json", self.host_pin.read_bytes())
        self.write("automation/native/bunfig.toml", CONFIG.read_bytes())
        self.real_invoke = host.invoke

    def git(self, *args):
        return subprocess.check_output([GIT, "-C", str(self.repo), *args], env=ENV, timeout=30)

    def write(self, name, data):
        file = self.repo / name
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_bytes(data)

    def commit(self):
        self.git("add", "--all")
        self.git("commit", "--quiet", "-m", "fixture")
        return self.git("rev-parse", "HEAD").decode().strip()

    def invoke(self, args, *, env, cwd=None, timeout=30, input_bytes=None):
        args = list(map(str, args))
        if args[0] == GIT:
            return self.real_invoke(args, env=env, cwd=cwd, timeout=timeout, input_bytes=input_bytes)
        if args[0] != HDIUTIL:
            self.assertEqual(file_digest(Path(args[0])), self.pin["bun"]["sha256"])
            if args[1:] == ["--version"]:
                return self.pin["bun"]["version"].encode() + b"\n"
            self.assertEqual(args[1:], [
                "--no-env-file", "--config=" + str(cwd / "automation/native/bunfig.toml"),
                "install", "--frozen-lockfile",
            ])
            self.assertEqual(list(Path(env["HOME"]).iterdir()), [])
            self.assertEqual(list(Path(env["BUN_INSTALL_CACHE_DIR"]).iterdir()), [])
            self.assertEqual((cwd / "bun.lock").read_bytes(), b"original lock\n")
            self.assertFalse((cwd / "node_modules").exists())
            for name in PACKAGES:
                package = cwd / "node_modules" / name
                package.mkdir(parents=True)
                (package / "package.json").write_text(json.dumps({"name": name, "version": "1.64.1"}))
                (package / "cli.js").write_text(f"// {name}\n")
            bin_dir = cwd / "node_modules/.bin"
            bin_dir.mkdir()
            (bin_dir / "playwright").symlink_to("../@playwright/test/cli.js")
            if self.install_mutation:
                self.install_mutation(cwd, args)
            return b"fixture frozen install\n"

        action = args[1]
        if action == "create":
            self.assertIn("Case-sensitive HFS+", args)
            self.stage = Path(args[args.index("-srcfolder") + 1])
            self.image = Path(args[-1])
            self.image.write_bytes(digest((self.stage / "payload" / HELPER_PATH).read_bytes()).encode())
            return b""
        if action == "imageinfo":
            return plistlib.dumps({"Format": "UDRO"})
        if action == "attach":
            self.assertIn("-readonly", args)
            self.mount = Path(args[args.index("-mountpoint") + 1])
            shutil.copytree(self.stage, self.mount, symlinks=True, dirs_exist_ok=True)
            if self.mount_mutation:
                self.mount_mutation(self.mount / "payload")
            entities = [
                {"dev-entry": "/dev/disk9876"},
                {"dev-entry": "/dev/disk9876s1", "mount-point": str(self.mount)},
            ]
            self.attached_images.append({
                "image-path": str(self.image), "system-entities": entities, "writeable": False,
            })
            return plistlib.dumps({"system-entities": entities})
        if action == "info":
            return plistlib.dumps({"images": self.images + self.attached_images})
        if action == "detach":
            self.detach_attempts.append(args[-1])
            self.assertEqual(args[-1], "/dev/disk9876")
            shutil.rmtree(self.mount / "payload")
            self.attached_images.clear()
            return b""
        raise AssertionError(args)

    def build(self, revision):
        exists = Path.exists
        with patch.object(self.host, "invoke", self.invoke), \
                patch.object(self.host, "TOOLCHAIN_PATH", self.host_pin), \
                patch.object(self.host.platform, "system", return_value="Darwin"), \
                patch.object(self.host.platform, "machine", return_value="arm64"), \
                patch.object(Path, "exists", lambda path: path.name != "PAYLOAD" and exists(path)), \
                patch.object(self.host.os, "statvfs", return_value=SimpleNamespace(f_flag=os.ST_RDONLY)):
            return self.host.build(self.repo, revision, self.bun, self.data, self.store)

    def assert_rejected(self, reason, revision):
        with self.assertRaisesRegex(self.host.BuildError, reason):
            self.build(revision)
        self.assertEqual(list(self.store.glob("*/build.json")), [])
        self.assertEqual(self.attached_images, [])

    def test_exact_commit_ignores_dirty_checkout_and_tracks_helper(self):
        self.load()
        first = self.commit()
        self.write(HELPER_PATH, b"export const value = 'B';\n")
        second = self.commit()
        self.write(HELPER_PATH, b"dirty helper\n")
        self.write("untracked.ts", b"dirty addition\n")
        first_build = self.build(first)
        second_build = self.build(second)
        first_receipt = json.loads(Path(first_build["receipt"]).read_text())
        second_receipt = json.loads(Path(second_build["receipt"]).read_text())
        self.assertEqual([first_receipt["commit"], second_receipt["commit"]], [first, second])
        for key in ("tree", "archiveSha256", "projectManifestSha256", "imageSha256"):
            self.assertNotEqual(first_receipt[key], second_receipt[key])
        first_manifest = json.loads(Path(first_build["receipt"]).with_name("manifest.json").read_text())
        second_manifest = json.loads(Path(second_build["receipt"]).with_name("manifest.json").read_text())
        for manifest, value in ((first_manifest, b"A"), (second_manifest, b"B")):
            project = manifest["project"]
            self.assertEqual(project[SPEC_PATH]["sha256"], digest(self.spec))
            self.assertEqual(project[HELPER_PATH]["sha256"], digest(b"export const value = '" + value + b"';\n"))
            self.assertTrue(project["run-tests"]["executable"])
            self.assertNotIn("untracked.ts", manifest["payload"])
            self.assertNotIn("private/auth/marker", manifest["payload"])
            self.assertEqual(manifest["payload"]["private/auth"]["target"], str(self.data / "auth"))
            self.assertEqual(manifest["payload"]["node_modules/.bin/playwright"]["target"], "../@playwright/test/cli.js")
        self.assertEqual(self.detach_attempts, ["/dev/disk9876", "/dev/disk9876"])
        self.assertEqual(self.attached_images, [])

    def test_archive_cannot_omit_or_transform_tracked_bytes(self):
        self.load()
        for attributes in (b"example.ts export-ignore\n", b"example.ts export-subst\n"):
            with self.subTest(attributes=attributes):
                self.write(".gitattributes", attributes)
                self.write(HELPER_PATH, b"$Format:%H$\n")
                self.assert_rejected("Git/archive mismatch", self.commit())
        self.assertEqual(self.attached_images, [])

    def test_catalog_matches_the_committed_spec(self):
        self.load()
        self.write(SPEC_PATH, b"changed spec\n")
        self.assert_rejected("Catalog source mismatch", self.commit())

    def test_project_link_cannot_escape(self):
        self.load()
        (self.repo / "external").symlink_to("../outside")
        self.assert_rejected("escapes", self.commit())

    def test_bun_digest_is_checked_before_bun_can_run(self):
        self.load()
        self.bun.write_text("#!/bin/sh\necho 1.4.4\n")
        self.assert_rejected("Bun SHA-256", self.commit())

    def test_frozen_install_exit_is_enforced(self):
        self.load()

        def fail_frozen(cwd, args):
            self.real_invoke([sys.executable, "-IB", "-c",
                              "import sys; sys.stderr.write('lockfile conflict'); sys.exit(23)"],
                             cwd=cwd, env=ENV, timeout=5)

        self.install_mutation = fail_frozen
        self.assert_rejected(r"frozen install rejected: .* exited 23: lockfile conflict", self.commit())

    def test_store_rejects_case_alias_of_either_writable_root_before_mkdir(self):
        self.load()
        rev = self.commit()
        if not (self.data / "AUTH").exists():
            self.skipTest("case-insensitive host filesystem required")
        for name in ("AUTH", "rUnS"):
            with self.subTest(target=name):
                self.store = self.data / name / "new" / "store"
                self.assert_rejected("Store overlaps writable data", rev)
                self.assertFalse(self.store.parent.exists())

    def test_store_accepts_neighbor_of_writable_roots(self):
        self.load()
        self.store = self.data / "runs-neighbor"
        self.assertTrue(Path(self.build(self.commit())["receipt"]).is_file())

    def test_package_roots_metadata_and_cli_require_exact_names(self):
        self.load()
        rev = self.commit()
        for wrong in ("Playwright-Core", "playwright-core/Package.json", "@playwright/test/CLI.js"):
            with self.subTest(path=wrong):
                self.store = self.root / wrong.replace("/", "_")

                def change_case(cwd, args):
                    modules = cwd / "node_modules"
                    relative = Path(wrong)
                    original = modules / relative.with_name(relative.name.lower())
                    temporary = original.with_name("temp-case-name")
                    original.rename(temporary)
                    temporary.rename(modules / relative)
                    if relative.name == "CLI.js":
                        shortcut = modules / ".bin/playwright"
                        shortcut.unlink()
                        shortcut.symlink_to("../@playwright/test/CLI.js")

                self.install_mutation = change_case
                self.assert_rejected("Missing inventory path", rev)
                self.assertEqual(self.detach_attempts, [])

    def test_matching_regular_digest_record_can_be_replayed(self):
        self.load()
        rev = self.commit()
        first = self.build(rev)
        self.assertEqual(self.build(rev), first)
        self.assertEqual([item.name for item in self.store.iterdir()], [first["imageSha256"]])

    def test_digest_record_rejects_symlink_to_identical_file(self):
        self.load()
        rev = self.commit()
        receipt = Path(self.build(rev)["receipt"])
        for name in ("build.json", "manifest.json", "image.dmg"):
            with self.subTest(name=name):
                artifact = receipt.with_name(name)
                outside = self.data / "runs" / name
                artifact.rename(outside)
                artifact.symlink_to(outside)
                try:
                    with self.assertRaisesRegex(self.host.BuildError, "conflicting build entry"):
                        self.build(rev)
                    self.assertTrue(artifact.is_symlink())
                finally:
                    artifact.unlink()
                    outside.rename(artifact)

    def test_digest_record_rejects_directory_artifact(self):
        self.load()
        rev = self.commit()
        receipt = Path(self.build(rev)["receipt"])
        manifest = receipt.with_name("manifest.json")
        manifest.unlink()
        manifest.mkdir()
        with self.assertRaisesRegex(self.host.BuildError, "conflicting build entry"):
            self.build(rev)
        self.assertTrue(manifest.is_dir())

    def assert_process_gone(self, pid, timeout):
        deadline = time.monotonic() + timeout
        while time.monotonic() < deadline:
            try:
                os.kill(pid, 0)
            except ProcessLookupError:
                return
            time.sleep(0.01)
        self.fail(f"Fixture process {pid} outlived its invocation")

    def check_terminated_tree(self, interrupt):
        self.load()
        child_pid = self.root / "child.pid"
        marker = self.root / "outlived"
        parent_code = """
from pathlib import Path
import os, subprocess, sys, time
child = subprocess.Popen([sys.executable, '-IB', '-c',
    'from pathlib import Path; import sys, time; time.sleep(0.8); Path(sys.argv[1]).touch()', sys.argv[2]],
    stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
Path(sys.argv[1]).write_text(f'{os.getpid()} {child.pid}')
time.sleep(2)
"""
        args = [sys.executable, "-IB", "-c", parent_code, str(child_pid), str(marker)]
        previous = signal.getsignal(signal.SIGALRM)
        if interrupt:
            signal.signal(signal.SIGALRM, self.host.terminate)
            signal.setitimer(signal.ITIMER_REAL, 0.3)
        try:
            exception = getattr(self.host, "BuildInterrupted", KeyboardInterrupt) if interrupt else self.host.BuildError
            with self.assertRaises(exception):
                self.real_invoke(args, env=ENV, timeout=1.5 if interrupt else 0.3)
        finally:
            signal.setitimer(signal.ITIMER_REAL, 0)
            signal.signal(signal.SIGALRM, previous)
        self.assertTrue(child_pid.is_file(), "The child tree must have started before cancellation")
        parent, descendant = map(int, child_pid.read_text().split())
        self.addCleanup(self.assert_process_gone, descendant, 3)
        self.assert_process_gone(parent, 0.15)
        self.assert_process_gone(descendant, 0.15)
        self.assertFalse(marker.exists())

    def test_invoke_timeout_reaps_owned_tree(self):
        self.check_terminated_tree(interrupt=False)

    def test_invoke_interrupt_reaps_owned_tree(self):
        self.check_terminated_tree(interrupt=True)

    def test_frozen_install_cannot_change_lock_or_escape_dependencies(self):
        self.load()
        rev = self.commit()

        def change_lock(cwd, args):
            (cwd / "bun.lock").write_text("replaced lock")

        def change_pin(cwd, args):
            (cwd / "node_modules/playwright-core/package.json").write_text(
                '{"name":"playwright-core","version":"0.0.0"}')

        def escape(cwd, args):
            (cwd / "node_modules" / "outside").symlink_to("../package.json")

        for mutation, reason in ((change_lock, "frozen lock changed"), (change_pin, "Package pin"),
                                 (escape, "escapes")):
            with self.subTest(mutation=mutation.__name__):
                self.install_mutation = mutation
                self.assert_rejected(reason, rev)

    def test_payload_compare_refuses_missing_extra_or_changed_mounted_files(self):
        self.load()
        rev = self.commit()
        self.images.append({
            "image-path": str(self.root / "other.dmg"), "system-entities": [
                {"dev-entry": "/dev/disk9875", "mount-point": str(self.root / "other-mount")},
            ], "writeable": False,
        })

        def remove(payload):
            (payload / HELPER_PATH).unlink()

        def add(payload):
            (payload / "extra.ts").touch()

        def executable(payload):
            (payload / "run-tests").chmod(0o644)

        def data_link(payload):
            (payload / "private/runs").unlink()
            (payload / "private/runs").symlink_to(self.data / "auth")

        for mutation, reason in ((remove, HELPER_PATH), (add, "extra.ts"), (executable, "run-tests"),
                                 (data_link, "private/runs")):
            with self.subTest(mutation=mutation.__name__):
                self.mount_mutation = mutation
                self.assert_rejected(reason, rev)
        self.assertEqual(self.detach_attempts, ["/dev/disk9876"] * 4)


class RealNativeBuildTest(unittest.TestCase):
    def remove_owned_if_detached(self, owned):
        mounts = plistlib.loads(subprocess.check_output([HDIUTIL, "info", "-plist"], env=ENV, timeout=30))
        for image in mounts["images"]:
            self.assertFalse(Path(image["image-path"]).is_relative_to(owned),
                             f"Acceptance image still attached. Retained {owned}")
        shutil.rmtree(owned)

    @unittest.skipUnless(os.environ.get("R7_T8_NATIVE_BUILD_ACCEPTANCE_REV"), "opt-in native UDRO build")
    def test_build_exact_commit_udro(self):
        revision = os.environ["R7_T8_NATIVE_BUILD_ACCEPTANCE_REV"]
        bun = os.environ["R7_T8_NATIVE_BUILD_ACCEPTANCE_BUN"]
        owned = Path(tempfile.mkdtemp(prefix="r7-t8-acceptance-")).resolve()
        self.addCleanup(self.remove_owned_if_detached, owned)
        data = make_data(owned)
        store = owned / "store"
        result = subprocess.run([
            "/usr/bin/python3", "-IB", str(HELPER), "build", "--repo", str(ROOT),
            "--revision", revision, "--bun", bun, "--data-private", str(data),
            "--store", str(store),
        ], env=ENV, text=True, capture_output=True, timeout=600)
        print(result.stderr, end="", flush=True)
        self.assertEqual(result.returncode, 0, result.stderr)
        reply = json.loads(result.stdout)
        receipt_path = Path(reply["receipt"])
        self.assertEqual(receipt_path, store / reply["imageSha256"] / "build.json")
        receipt = json.loads(receipt_path.read_text())
        manifest = json.loads(receipt_path.with_name("manifest.json").read_text())
        self.assertEqual(receipt["commit"], revision)
        self.assertEqual(receipt["tree"], subprocess.check_output(
            [GIT, "-C", str(ROOT), "rev-parse", revision + "^{tree}"], env=ENV, timeout=30).decode().strip())
        self.assertEqual(receipt["imageSha256"], file_digest(receipt_path.with_name("image.dmg")))
        for component, field in (("project", "projectManifestSha256"), ("deps", "depsManifestSha256"),
                                 ("payload", "assembledManifestSha256")):
            self.assertEqual(receipt[field], digest(json.dumps(
                manifest[component], sort_keys=True, ensure_ascii=True, separators=(",", ":")).encode()))
        self.assertEqual(receipt["lockSha256"], manifest["project"]["bun.lock"]["sha256"])
        self.assertEqual(receipt["bunSha256"], file_digest(Path(bun)))
        self.assertEqual(receipt["bunSha256"], manifest["payload"]["runtime/bin/bun"]["sha256"])
        self.assertEqual({name: pin["version"] for name, pin in receipt["packages"].items()},
                         {name: "1.64.1" for name in PACKAGES})
        for name, pin in receipt["packages"].items():
            self.assertIn(pin["root"] + "/package.json", manifest["payload"])
        for name in ("run-tests", "playwright.config.ts", "automation/native/bunfig.toml",
                     "automation/runner/failure-reporter.ts", "automation/snapshots/current.json"):
            self.assertIn(name, manifest["project"])
        self.assertTrue(manifest["project"]["run-tests"]["executable"])
        for name in ("auth", "runs"):
            self.assertEqual(manifest["payload"]["private/" + name],
                             {"kind": "symlink", "target": str(data / name)})
        self.assertNotIn("private/auth/marker", manifest["payload"])
        self.assertEqual([item.name for item in store.iterdir()], [receipt["imageSha256"]])
        print(json.dumps({"receipt": receipt, "counts": {name: len(manifest[name])
                           for name in ("project", "deps", "payload")}}, sort_keys=True), flush=True)


class HostLaunchTest(unittest.TestCase):
    def test_native_yandex_path_survives_without_trusting_a_verified_binding(self):
        host = load_host()
        with tempfile.TemporaryDirectory() as directory:
            path = "/Applications/Yandex.app/Contents/MacOS/Yandex"
            with patch.dict(os.environ, {"R7_YANDEX_EXECUTABLE": path,
                                         "R7_YANDEX_VERIFIED_EXECUTABLE": "/forged"}):
                result = host.native_environment(Path(directory), Path("/browser-cache"), "fixture")
            self.assertEqual(result.get("R7_YANDEX_EXECUTABLE"), path)
            self.assertNotIn("R7_YANDEX_VERIFIED_EXECUTABLE", result)

    def setUp(self):
        temporary = tempfile.TemporaryDirectory(prefix="r7-t8-host-")
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name).resolve()
        self.host = load_host()
        self.data = make_data(self.root)
        self.store = self.root / "store"
        self.store.mkdir(mode=0o700)
        self.targets = self.host.data_targets(self.data, self.store)
        self.scratch = self.root / "scratch"
        self.mount = self.scratch / "mount"
        self.payload = self.mount / "payload"
        (self.payload / "private").mkdir(parents=True)
        for role, target in self.targets.items():
            (self.payload / "private" / role).symlink_to(target)
        self.image = self.root / "image.dmg"
        self.image.write_bytes(b"synthetic immutable image")
        self.image_digest = file_digest(self.image)
        self.image_identity = self.host.identity(self.image.lstat())
        self.devices = {("/dev/disk9876", None), ("/dev/disk9876s1", str(self.mount))}
        self.manifests = {"payload": self.host.disk_manifest(self.payload)}
        self.own = self.attachment(self.image, self.devices)

    def attachment(self, image, pairs):
        return {"image-path": str(image), "writeable": False, "system-entities": [
            {"dev-entry": device, **({"mount-point": point} if point else {})} for device, point in pairs
        ]}

    def snapshot(self, *, mounts=None, attached=None, info=None, readonly=True, fd=None):
        opened_here = fd is None
        if opened_here:
            fd = os.open(self.mount, os.O_RDONLY | os.O_DIRECTORY)
        rows = [self.own] if info is None else info
        paths = [(self.mount, "/dev/disk9876s1")] if mounts is None else mounts

        def image_info(args, _env):
            return {"images": rows} if args[0] == "info" else {"Format": "UDRO"}

        exists = Path.exists
        try:
            with patch.object(self.host, "image_info", image_info), \
                    patch.object(Path, "exists", lambda path: path.name != "PAYLOAD" and exists(path)), \
                    patch.object(self.host, "mount_table", return_value=paths), \
                    patch.object(self.host.os, "statvfs", return_value=SimpleNamespace(f_flag=os.ST_RDONLY)), \
                    patch.object(self.host.os, "fstatvfs",
                                 return_value=SimpleNamespace(f_flag=os.ST_RDONLY if readonly else 0)):
                self.host.check_launch_mount(self.image, self.image_identity, self.image_digest, self.mount,
                                             fd, self.manifests, self.targets, self.scratch, ENV,
                                             self.devices if attached is None else attached)
        finally:
            if opened_here:
                os.close(fd)

    def test_snapshot_rejects_writable_shadow_overlay_and_attach_mismatch(self):
        self.snapshot()
        for modified, reason in (
                ({"readonly": False}, "live read-only mount handle"),
                ({"info": [{**self.own, "writeable": True}]}, "writable or has a shadow"),
                ({"info": [{**self.own, "shadow-path": "unexpected"}]}, "writable or has a shadow"),
                ({"attached": self.devices | {("/dev/disk555", None)}}, "attach/info mismatch"),
                ({"mounts": [(self.mount, "/dev/disk42")]}, "kernel mount table"),
                ({"mounts": []}, "kernel mount table")):
            with self.subTest(reason=reason), self.assertRaisesRegex(self.host.BuildError, reason):
                self.snapshot(**modified)
        for relative in ("tests/web-pc/fixtures", "playwright.config.ts", "node_modules"):
            with self.subTest(relative=relative), self.assertRaisesRegex(self.host.BuildError, "nested mount"):
                self.snapshot(mounts=[(self.mount, "/dev/disk9876s1"), (self.payload / relative, "/dev/disk19")])

    def test_snapshot_rejects_replaced_image_path_digest_and_live_handle(self):
        self.snapshot()
        original = self.image.read_bytes()
        self.image.write_bytes(b"wrong bits in the same file")
        with self.assertRaisesRegex(self.host.BuildError, "wrong SHA-256"):
            self.snapshot()
        self.image.write_bytes(original)
        self.snapshot()
        previous = self.mount.rename(self.scratch / "old-mount")
        self.mount.mkdir()
        fd = os.open(previous, os.O_RDONLY | os.O_DIRECTORY)
        try:
            with self.assertRaisesRegex(self.host.BuildError, "replaced the live"):
                self.snapshot(fd=fd)
        finally:
            os.close(fd)
        self.mount.rmdir()
        previous.rename(self.mount)
        replacement = self.image.with_name("same-name-replacement")
        replacement.write_bytes(original)
        replacement.replace(self.image)
        with self.assertRaisesRegex(self.host.BuildError, "wrong SHA-256"):
            self.snapshot()

    def test_data_targets_cannot_be_private_alias_or_indirect_links(self):
        check = lambda: self.host.check_data_links(self.payload, self.targets, self.scratch)
        check()
        link = self.payload / "private/auth"
        link.unlink()
        (self.root / "worktree-private").symlink_to(self.data)
        link.symlink_to(self.root / "worktree-private/auth")
        with self.assertRaisesRegex(self.host.BuildError, "Incorrect direct auth"):
            check()
        link.unlink()
        link.symlink_to(self.targets["runs"])
        with self.assertRaisesRegex(self.host.BuildError, "Incorrect direct auth"):
            check()
        private = self.payload / "private"
        private.rename(self.payload / "old-private")
        private.symlink_to(self.data)
        with self.assertRaisesRegex(self.host.BuildError, "private directory is not a physical"):
            check()

    def test_cleanup_detaches_only_matching_image_device_and_mountpoint(self):
        other_mount = self.root / "foreign-mount"
        unrelated = self.attachment(self.image, {("/dev/disk9877", str(other_mount))})
        another_image = self.attachment(self.root / "foreign" / "image.dmg",
                                        {("/dev/disk9878", str(self.mount))})
        rows = [self.own, unrelated, another_image]
        calls = []

        def detach(args, **_):
            calls.append(args)
            rows.remove(self.own)

        with patch.object(self.host, "image_info", side_effect=lambda *_: {"images": rows}), \
                patch.object(self.host, "invoke", detach):
            self.host.detach_owned(self.image, self.mount, ENV, self.devices, by_mount=True)
            self.host.detach_owned(self.image, self.mount, ENV, self.devices, by_mount=True)
        self.assertEqual(calls, [[HDIUTIL, "detach", "/dev/disk9876"]])
        self.assertEqual(rows, [unrelated, another_image])

    def test_confirmation_requires_operation_phase_generation_and_both_observed_edges(self):
        pid, cli, worker, short = 1001, 1002, 1003, 1004
        bun = str(self.payload / "runtime/bin/bun")
        start = {"version": 1, "nonce": "launch-only", "launchRef": "fresh", "pid": pid,
                 "root": str(self.payload), "bun": bun, "cli": str(self.payload / "test.js"),
                 "worker": str(self.payload / "worker.js"), "imageSha256": self.image_digest}
        operation = "9a27ddb6-0354-4071-8c43-86b4a2d39081"
        phase = "products-0001"
        request = {**self.host.start_envelope(start), "operationId": operation,
                   "phases": [{"phase": phase, "cliPid": cli, "workerPids": [worker, short]}]}
        children = {pid: [cli], cli: [worker, short]}
        images = {key: self.host.ProcessImage(key, parent, (1, key), bun)
                  for key, parent in ((pid, os.getpid()), (cli, pid), (worker, cli), (short, cli))}
        prefix = (bun, *self.host.bun_flags(self.payload))
        scripts = {
            pid: (*prefix, str(self.payload / "automation/runner/run.ts")),
            cli: (*prefix, start["cli"], "test", "--config=" + str(self.payload / "playwright.config.ts"),
                  f"--test-list={self.payload}/private/runs/run/fixture_{operation}/playwright-{phase}.txt"),
            worker: (*prefix, start["worker"]),
            short: (*prefix, start["worker"]),
        }
        reader = SimpleNamespace(image=images.get, children=lambda key: children.get(key, ()), arguments=scripts.get)
        launch = self.host.LaunchProcesses(pid, bun, reader)
        launch.sample()
        del images[short]
        launch.sample()
        confirm = lambda value: self.host.confirm_request(value, start, launch)
        self.assertEqual(confirm(request)["workers"], [{"phase": phase, "cliPid": cli, "workerPid": worker}])
        for overrides in ({"nonce": "stale"}, {"launchRef": "stale"}, {"pid": 1100},
                          {"operationId": "7474e827-dd4c-4c86-b40f-2ad0b75ef92f"},
                          {"phases": [{**request["phases"][0], "phase": "products-0002"}]},
                          {"phases": [{**request["phases"][0], "cliPid": 1101}]}):
            with self.subTest(overrides=overrides), self.assertRaises(self.host.BuildError):
                confirm({**request, **overrides})
        images[worker] = images[worker]._replace(birth=(2, worker))
        launch.sample()
        self.assertEqual(confirm(request)["workers"], [])
        images[pid] = images[pid]._replace(birth=(2, pid))
        with self.assertRaisesRegex(self.host.BuildError, "generation"):
            confirm(request)

    def test_admission_is_regular_file_locked_to_full_project_identity_and_selected_pair(self):
        path = self.store / "launch-admissions.json"
        receipt = {"commit": "a" * 40, "projectManifestSha256": "b" * 64}
        pair = {"id": "SM-0001", "project": "webkit", "file": SPEC_PATH}
        catalog = {"SM-0001": {"file": SPEC_PATH}}
        data = {"version": 1, "entries": [{**receipt, "scope": [pair]}]}
        self.host.write_record(path, data)
        self.assertEqual(self.host.load_admission(self.store, receipt, catalog), [pair])
        with self.assertRaises(FileExistsError):
            self.host.write_record(path, {"stale": True})
        with self.assertRaisesRegex(self.host.BuildError, "No unique reviewed"):
            self.host.load_admission(self.store, {**receipt, "projectManifestSha256": "c" * 64}, catalog)
        with self.assertRaisesRegex(self.host.BuildError, "Invalid or duplicate"):
            self.host.load_admission(self.store, receipt, {"SM-0001": {"file": "other.spec.ts"}})
        elsewhere = path.rename(self.root / "other.json")
        path.symlink_to(elsewhere)
        with self.assertRaises(OSError):
            self.host.load_admission(self.store, receipt, catalog)


    def model_run(self, *, post_rows=None, attach_error=None, info_error=None, attach_result=None,
                  detach_action=None, supervise_action=None, foreign_when="before-snapshot", foreign_pairs=None):
        """Drive real host run and cleanup with only the OS mount boundary replaced."""
        run_scratch = Path(tempfile.mkdtemp(prefix="run-scratch-", dir=self.root))
        self.run_scratch = run_scratch
        run_mount = run_scratch / "mount"
        pairs = {("/dev/disk9876", None), ("/dev/disk9876s1", str(run_mount))}
        foreign = self.attachment(self.image, foreign_pairs if foreign_pairs is not None else {
            ("/dev/disk9875", None), ("/dev/disk9875s1", str(self.root / "existing-copy")),
        })
        mounted = self.attachment(self.image, pairs)
        attempted = False
        current = [foreign] if foreign_when == "before-snapshot" else []
        self.remaining_attachments = current
        self.foreign_attachment = foreign
        self.detach_calls = []
        self.pre_attach_info = 0

        def image_info(args, _env, **_):
            nonlocal attempted
            if args[0] == "imageinfo":
                return {"Format": "UDRO"}
            if args[0] == "attach":
                attempted = True
                current.extend(post_rows if post_rows is not None else [mounted])
                if foreign_when == "at-attach":
                    current.append(foreign)
                if attach_error:
                    raise attach_error
                return mounted if attach_result is None else attach_result
            self.assertEqual(args, ["info", "-plist"])
            if not attempted:
                self.pre_attach_info += 1
            if info_error and attempted:
                raise info_error
            return {"images": list(current)}

        def detach(args, **_):
            self.assertEqual(list(args[:2]), [HDIUTIL, "detach"])
            self.detach_calls.append(args[2])
            if detach_action:
                detach_action()
            current.remove(mounted)
            if foreign_when == "after-detach":
                current.append(foreign)

        def mounts():
            return [Path(point) for row in current for _, point in
                    self.host.entity_pairs(row["system-entities"]) if point is not None and Path(point) == run_mount]

        def supervise(*_):
            if foreign_when == "during-run":
                current.append(foreign)
            return 0 if supervise_action is None else supervise_action()

        receipt = {"dataTargets": self.targets, "commit": "a" * 40, "tree": "b" * 40,
                   "platform": "darwin", "arch": "arm64", "bunVersion": "1.4.4",
                   **{key: "c" * 64 for key in ("bunSha256", "projectManifestSha256", "depsManifestSha256", "lockSha256")}}
        with patch.object(self.host, "load_run_build", return_value=(self.image, self.image_identity,
                          receipt, {}, [])), \
                patch.object(self.host, "browser_cache", return_value=self.root), \
                patch.object(self.host.tempfile, "mkdtemp", return_value=str(run_scratch)), \
                patch.object(self.host, "image_info", image_info), \
                patch.object(self.host, "invoke", detach), \
                patch.object(self.host, "mountpoints", mounts), \
                patch.object(self.host, "check_launch_mount"), \
                patch.object(self.host, "run_inputs", return_value=(self.payload / "cli", self.payload / "worker", {})), \
                patch.object(self.host, "supervise", supervise):
            return self.host.run(self.store, self.image_digest, [])

    def test_known_attachment_detaches_with_a_disjoint_same_image_copy(self):
        for when in ("before-snapshot", "during-run", "after-detach"):
            with self.subTest(foreign_attachment=when):
                status = self.model_run(foreign_when=when, supervise_action=lambda: 75)
                self.assertEqual(status, 75)
                self.assertEqual(self.detach_calls, ["/dev/disk9876"])
                self.assertEqual(self.remaining_attachments, [self.foreign_attachment])
                self.assertFalse(self.run_scratch.exists())
                self.assertEqual(self.pre_attach_info, 1)

    def test_known_attachment_rejects_an_unattributed_partial_or_overlapping_copy(self):
        for pairs in (
                {("/dev/disk9875", None)},
                {("/dev/disk9876", None), ("/dev/disk9876s2", str(self.root / "other-mount"))},
                {("/dev/disk9875", None), ("/dev/disk9875s1", str(self.root / "other-mount")), ("/dev/disk9874s1", None)}):
            with self.subTest(foreign_pairs=pairs):
                with self.assertRaises(self.host.ProcessCleanupError):
                    self.model_run(foreign_when="during-run", foreign_pairs=pairs)
                receipt = json.loads((self.run_scratch / "cleanup.json").read_bytes())
                self.assertEqual(receipt["state"], "retained")
                self.assertEqual(self.remaining_attachments[-1], self.foreign_attachment)
                self.assertEqual(self.detach_calls, [])

    def test_missing_attach_receipt_keeps_concurrent_same_image_devices_for_review(self):
        with self.assertRaises(self.host.ProcessCleanupError):
            self.model_run(foreign_when="at-attach", attach_error=self.host.BuildError("fixture lost attach response"))
        receipt = json.loads((self.run_scratch / "cleanup.json").read_bytes())
        self.assertEqual(receipt["attachPairs"], [])
        self.assertEqual(len(receipt["observedAttachments"]), 2)
        self.assertIn("fixture lost attach response", receipt["launchError"])
        self.assertEqual(len(self.remaining_attachments), 2)
        self.assertEqual(self.detach_calls, [])

    def test_partial_attach_retains_new_unmounted_device_and_leaves_existing_copy(self):
        partial = self.attachment(self.image, {("/dev/disk9876", None)})
        try:
            self.model_run(post_rows=[partial], attach_error=self.host.BuildError("fixture incomplete attach"))
        except (self.host.BuildError, self.host.ProcessCleanupError):
            pass
        self.assertTrue((self.run_scratch / "cleanup.json").is_file(), "new unmounted device requires a cleanup receipt")
        receipt = json.loads((self.run_scratch / "cleanup.json").read_bytes())
        self.assertIn("/dev/disk9876", json.dumps(receipt))
        self.assertIn("/dev/disk9875", json.dumps(receipt))
        self.assertIn("fixture incomplete attach", json.dumps(receipt))
        self.assertEqual(self.detach_calls, [])
        self.assertEqual(self.pre_attach_info, 1)

    def test_failed_attach_with_only_existing_same_image_does_not_detach_or_retain_it(self):
        with self.assertRaisesRegex(self.host.BuildError, "fixture rejected before allocation"):
            self.model_run(post_rows=[], attach_error=self.host.BuildError("fixture rejected before allocation"))
        self.assertFalse(self.run_scratch.exists())
        self.assertEqual(self.detach_calls, [])
        self.assertEqual(self.pre_attach_info, 1)

    def test_bad_cleanup_info_retains_receipt_even_if_the_attach_returned_no_pairs(self):
        for error in (ValueError("fixture malformed info"), plistlib.InvalidFileException("fixture unparseable info")):
            with self.subTest(error=type(error).__name__):
                with self.assertRaises(self.host.ProcessCleanupError):
                    self.model_run(post_rows=[], attach_error=self.host.BuildError("fixture incomplete attach"),
                                   info_error=error)
                receipt = json.loads((self.run_scratch / "cleanup.json").read_bytes())
                self.assertIn(str(error), receipt["reason"])
                self.assertIn("/dev/disk9875", json.dumps(receipt["beforeAttachments"]))
                self.assertIsNone(receipt["observedAttachments"])
                self.assertEqual(self.detach_calls, [])
                self.assertEqual(self.pre_attach_info, 1)

    def test_malformed_attach_response_preserves_the_observed_partial_device(self):
        partial = self.attachment(self.image, {("/dev/disk9876", None)})
        response = {"system-entities": [{"dev-entry": "/dev/disk9876"}, {"dev-entry": 9876}]}
        with self.assertRaises(self.host.ProcessCleanupError):
            self.model_run(post_rows=[partial], attach_result=response)
        receipt = json.loads((self.run_scratch / "cleanup.json").read_bytes())
        self.assertIn("Invalid hdiutil device or mountpoint", receipt["launchError"])
        self.assertEqual(receipt["observedAttachments"][-1], [["/dev/disk9876", None]])
        self.assertEqual(self.detach_calls, [])

    def test_signal_during_successful_detach_controls_host_exit(self):
        completed = self.data / "runs/result.json"
        saved = b'{"outcome":"passed","exitCode":0}'

        def supervisor_exit():
            completed.write_bytes(saved)
            return 0

        status = self.model_run(supervise_action=supervisor_exit,
                                detach_action=lambda: self.host.terminate(signal.SIGTERM, None))
        self.assertEqual(status, 143)
        self.assertEqual(completed.read_bytes(), saved)
        self.assertEqual(self.detach_calls, ["/dev/disk9876"])
        self.assertFalse(self.run_scratch.exists())

    def test_signal_during_detach_invocation_retains_unconfirmed_mount_and_signal_exit(self):
        original_invoke = self.host.invoke

        def interrupted():
            def launch(*_args, **_kwargs):
                self.host.terminate(signal.SIGTERM, None)
                return SimpleNamespace(pid=1001, returncode=None, stdin=None, stdout=None, stderr=None)

            with patch.object(self.host.subprocess, "Popen", launch), patch.object(self.host, "terminate_command"):
                original_invoke([HDIUTIL, "detach", "/dev/disk9876"], env=ENV)

        try:
            status = self.model_run(detach_action=interrupted)
        except self.host.BuildInterrupted:
            status = None
        self.assertTrue((self.run_scratch / "cleanup.json").is_file(), "uncertain detach requires a cleanup receipt")
        receipt = json.loads((self.run_scratch / "cleanup.json").read_bytes())
        self.assertIn("/dev/disk9876", json.dumps(receipt))
        self.assertEqual(status, 143)
        self.assertEqual(self.detach_calls, ["/dev/disk9876"])

    def test_cleanup_keeps_same_generation_after_exec_and_reparent_but_excludes_foreign_reuse(self):
        coordinator, child, foreign = 1001, 1002, 1003
        bun = str(self.payload / "runtime/bin/bun")
        known = {coordinator: self.host.ProcessImage(coordinator, os.getpid(), (1, 1), bun),
                 child: self.host.ProcessImage(child, coordinator, (1, 2), "/bin/sh"),
                 foreign: self.host.ProcessImage(foreign, coordinator, (1, 3), "/bin/sh")}
        reader = SimpleNamespace(image=lambda pid: known.get(pid) if pid in known and known[pid].image else None,
                                 generation=lambda pid: known[pid].birth if pid in known else None,
                                 children=lambda pid: [child, foreign] if pid == coordinator else [],
                                 arguments=lambda _: (bun,))
        processes = self.host.LaunchProcesses(coordinator, bun, reader)
        processes.sample()
        del known[coordinator]
        known[child] = known[child]._replace(parent=1, image=bun)
        known[foreign] = known[foreign]._replace(parent=1, birth=(2, 3))
        processes.sample()
        self.assertIsNone(processes.matches(child, coordinator, (bun,)))
        expected = [(child, known[child].birth)]
        for image in (bun, None):
            with self.subTest(image=image):
                known[child] = known[child]._replace(image=image)
                self.assertEqual(list(processes.live()), expected)
                with patch.object(self.host.os, "kill") as kill:
                    self.host.signal_owned(processes, signal.SIGTERM)
                kill.assert_called_once_with(child, signal.SIGTERM)


class ProbeServer(BaseHTTPRequestHandler):
    def handle(self):
        try:
            super().handle()
        except (BrokenPipeError, ConnectionResetError):
            pass

    def do_GET(self):
        body = b"<html><title>Native launch fixture</title><p>loopback</p></html>"
        self.send_response(200)
        self.send_header("Content-Type", "text/html")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *_):
        pass


SYNTHETIC_PROBE = r"""
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const runs = new URL('../../../private/runs/', import.meta.url);
const blocked = ['NODE_OPTIONS','NODE_PATH','BUN_CONFIG','BUN_OPTIONS','BUN_PRELOAD','DYLD_INSERT_LIBRARIES','BASH_ENV',
  'WK_CHECKOUT_PATH','PW_TEST_SOURCE_TRANSFORM','PW_TEST_SOURCE_TRANSFORM_SCOPE','PW_TEST_CONNECT_WS_ENDPOINT',
  'R7_NATIVE_CONTROL','R7_NATIVE_NONCE','JUXT_TOKEN','JUXT_TOKEN_CODEX','R7_USER2_LOGIN','R7_USER2_PASSWORD',
  'R7_USER3_LOGIN','R7_USER3_PASSWORD','R7_USER3_FULL_NAME'];
const cacheKeys = ['HOME','TMPDIR','PWTEST_CACHE_DIR','BUN_INSTALL_CACHE_DIR'];
const require = createRequire(import.meta.url);
const note = (kind, extra = {}) => appendFileSync(new URL('native-probe.jsonl', runs), JSON.stringify({
  kind, pid: process.pid, ppid: process.ppid, execPath: process.execPath, cwd: process.cwd(), argv: process.argv,
  flags: process.execArgv,
  cache: Object.fromEntries(cacheKeys.map(k => [k, process.env[k]])),
  transpiler: process.env.BUN_RUNTIME_TRANSPILER_CACHE_PATH, browserCache: process.env.PLAYWRIGHT_BROWSERS_PATH,
  path: process.env.PATH, leakedKeys: blocked.filter(k => process.env[k] !== undefined),
  primaryConfigured: process.env.R7_USER1_LOGIN === 'n2-dummy-primary-override' &&
    process.env.R7_USER1_PASSWORD === 'n2 password with spaces' && process.env.R7_USER1_FULL_NAME === 'Dummy Primary',
  primaryPresent: ['LOGIN','PASSWORD','FULL_NAME'].some(k => process.env['R7_USER1_' + k] !== undefined),
  peerVisible: process.env.R7_USER2_FULL_NAME === 'Dummy Peer',
  peerPresent: process.env.R7_USER2_FULL_NAME !== undefined,
  packages: ['@playwright/test','playwright','playwright-core','dotenv'].map(k => require.resolve(k)),
  ...extra,
}) + '\n');

note('loaded');

export function stamp(info) {
  note('attempt', { project: info.project.name, file: info.file, retry: info.retry, workerIndex: info.workerIndex,
    phase: JSON.parse(process.env.R7_ATTEMPT_PHASE) });
}

export function inspectReadOnly(file, helper) {
  return [file, helper].map(path => {
    const hash = () => new Bun.CryptoHasher('sha256').update(readFileSync(path)).digest('hex');
    const before = hash();
    let code = 'writable';
    try { writeFileSync(path, '', { flag: 'a' }); }
    catch (error) { code = error.code; }
    return { code, unchanged: before === hash() };
  });
}

export function mode() { return readFileSync(new URL('mode', runs), 'utf8'); }
export function verifyVariant(kind, variant) {
  note('variant', { kind, variant });
  return readFileSync(new URL('expected-' + kind, runs), 'utf8') === variant;
}
export function released() {
  try { return readFileSync(new URL('released', runs), 'utf8') === 'yes'; } catch { return false; }
}
"""

SYNTHETIC_SETUP = r"""
import { test, expect } from '@playwright/test';
import { savePreparedState } from '../../../automation/runner/accounts';
import { browserIdForProject } from '../../../automation/runner/selection';
import { stamp } from '../fixtures/native-probe';
test.use({ storageState: {cookies: [], origins: []} });
test('SM-0000 Native launch fixture setup', {tag: ['@smoke','@accounts-1']}, async ({context, page}, info) => {
  stamp(info);
  await page.goto('/setup');
  await context.addCookies([{ name: 'team-at', value: 'n2-dummy-cookie', domain: '127.0.0.1',
    path: '/', expires: Math.floor(Date.now()/1000) + 3600, secure: false, httpOnly: true, sameSite: 'Lax' }]);
  await savePreparedState(context, 1, browserIdForProject(info.project.name));
  await expect(page).toHaveTitle('Native launch fixture');
});
"""

SYNTHETIC_PRODUCT = r"""
// Источник: синтетическая строка 00000000-0000-4000-8000-000000000022
import { test, expect } from '@playwright/test';
import { inspectReadOnly, mode, released, stamp, verifyVariant } from '../fixtures/native-probe';
import { helperVariant } from '../fixtures/native-variant-helper';
const specVariant = 'native-cache-spec-A';

test('SM-0001 Native launch fixture product', {tag: ['@smoke','@accounts-1']}, async ({page, context}, info) => {
  stamp(info);
  await page.goto('/product');
  const cookies = await context.cookies();
  expect(cookies.some(cookie => cookie.name === 'team-at' && cookie.value === 'n2-dummy-cookie')).toBe(true);
  if (process.execPath.includes('/r7-native-run-')) {
    expect(inspectReadOnly(info.file, new URL('../fixtures/native-variant-helper.ts', import.meta.url))).toEqual([
      { code: 'EROFS', unchanged: true }, { code: 'EROFS', unchanged: true },
    ]);
  }
  expect(verifyVariant('helper', helperVariant)).toBe(true);
  expect(verifyVariant('spec', specVariant)).toBe(true);
  const behavior = mode();
  if (behavior === 'wait') while (!released()) await Bun.sleep(25);
  await test.step('fixture assertion for retry and PNG', async () => {
    expect(behavior !== 'fail' && (behavior !== 'retry' || info.retry === 1)).toBe(true);
  });
});
""" + "\n// " + "spec padding " * 480


def synthetic_helper(variant):
    return f"export const helperVariant = 'native-cache-helper-{variant}';\n// " + "helper padding " * 480


@unittest.skipUnless(os.environ.get("R7_T8_NATIVE_LAUNCH_ACCEPTANCE_REV"), "opt-in mounted native Runner")
class RealNativeLaunchTest(unittest.TestCase):
    def setUp(self):
        self.owned = Path(tempfile.mkdtemp(prefix="r7-t8-n2-", dir="/private/tmp"))
        self.addCleanup(self.clean_fixture)
        self.data = make_data(self.owned)
        self.store = self.owned / "store"
        self.repo = self.owned / "candidate"
        self.bun = Path(os.environ["R7_T8_NATIVE_LAUNCH_ACCEPTANCE_BUN"])
        self.base = Path(os.environ["R7_T8_NATIVE_LAUNCH_ACCEPTANCE_REPO"])
        self.revision = os.environ["R7_T8_NATIVE_LAUNCH_ACCEPTANCE_REV"]
        self.git_env = {
            **ENV, "GIT_CONFIG_GLOBAL": "/dev/null", "GIT_CONFIG_NOSYSTEM": "1",
            "GIT_AUTHOR_NAME": "Native launch fixture", "GIT_AUTHOR_EMAIL": "n2@example.invalid",
            "GIT_COMMITTER_NAME": "Native launch fixture", "GIT_COMMITTER_EMAIL": "n2@example.invalid",
        }
        self.helper = self.base / "automation/native/verified.py"
        self.host = load_host(self.helper)
        self.procs = self.host.DarwinProcesses()
        self.children = []
        self.scratch = {}
        self.server = ThreadingHTTPServer(("127.0.0.1", 0), ProbeServer)
        self.server_thread = Thread(target=self.server.serve_forever, daemon=True)
        self.server_thread.start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)
        self.origin = f"http://127.0.0.1:{self.server.server_port}"
        self.env = {
            **ENV, "PLAYWRIGHT_BROWSERS_PATH": os.environ["R7_T8_NATIVE_LAUNCH_ACCEPTANCE_BROWSER_CACHE"],
            "BASE_URL": self.origin, "R7_USER1_LOGIN": "n2-dummy-primary-override",
            "R7_USER3_LOGIN": "n2-dummy-third-user", "JUXT_TOKEN_CODEX": "n2-dummy-ambient-token",
        }
        self.external = self.owned / "external"
        self.external.mkdir()
        (self.external / "bun").write_text(f"#!/bin/sh\ntouch '{self.external / 'path-executed'}'\n")
        (self.external / "bun").chmod(0o700)
        preload = self.external / "preload.cjs"
        preload.write_text(f"require('node:fs').writeFileSync({json.dumps(str(self.external / 'preload-executed'))}, 'bad')")
        self.env.update({
            "PATH": str(self.external) + ":" + ENV["PATH"], "NODE_OPTIONS": f"--require={preload}",
            "NODE_PATH": str(self.external), "BUN_OPTIONS": f"--preload={preload}",
            "PW_TEST_SOURCE_TRANSFORM": str(preload), "PW_TEST_SOURCE_TRANSFORM_SCOPE": str(self.external),
            "PWTEST_CACHE_DIR": str(self.external), "BUN_INSTALL_CACHE_DIR": str(self.external),
            "BUN_RUNTIME_TRANSPILER_CACHE_PATH": str(self.external), "WK_CHECKOUT_PATH": str(self.external),
        })
        self.dotenv = (
            "BASE_URL='invalid-on-purpose'\nCORP_LOGIN_HOST='127.0.0.1'\n"
            "R7_USER1_LOGIN='n2-file-login'\nR7_USER1_PASSWORD='n2 password with spaces'\n"
            'R7_USER1_FULL_NAME="Dummy Primary"\nR7_USER2_LOGIN=n2-dummy-peer-login\n'
            "R7_USER2_PASSWORD=n2-dummy-peer-password\nR7_USER2_FULL_NAME=' Dummy Peer '\n"
        )
        self.secret_markers = ("n2-dummy-primary-override", "n2-dummy-ambient-token", "n2-dummy-peer-password",
                               "n2 password with spaces", "n2-dummy-dotenv-token")
        (self.data / ".env.r7").write_text(self.dotenv)
        (self.data / ".env.juxt").write_text("JUXT_TOKEN='n2-dummy-dotenv-token'\n")
        (self.data / "runs/mode").write_text("pass")
        (self.data / "runs/expected-helper").write_text("native-cache-helper-A")
        (self.data / "runs/expected-spec").write_text("native-cache-spec-A")
        self.prepare_image()

    def command(self, args, *, env=None, timeout=120):
        print("+", shlex.join(map(str, args)), flush=True)
        return subprocess.run(args, text=True, capture_output=True, env=env or self.git_env, timeout=timeout)

    def git(self, *args):
        reply = self.command([GIT, "-C", self.repo, *args])
        self.assertEqual(reply.returncode, 0, reply.stderr)
        return reply.stdout.strip()

    def prepare_image(self):
        candidate = self.command([GIT, "-C", self.base, "rev-parse", "HEAD"])
        self.assertEqual(candidate.stdout.strip(), self.revision)
        edited = self.command([GIT, "-C", self.base, "diff", "--name-only", "HEAD", "--",
                               "automation/native/verified.py", "automation/native/toolchain.json"])
        self.assertEqual(edited.returncode, 0, edited.stderr)
        self.assertEqual(edited.stdout, "")
        clone = self.command([GIT, "clone", "--quiet", "--shared", "--no-checkout", "--no-tags", self.base, self.repo])
        self.assertEqual(clone.returncode, 0, clone.stderr)
        self.git("checkout", "--detach", self.revision)
        self.assertEqual(self.git("rev-parse", "HEAD"), self.revision)
        catalog_path = self.repo / "automation/catalog/web-pc.json"
        catalog = json.loads(catalog_path.read_bytes())
        entries = [entry for entry in catalog["tests"] if entry["id"] in {"SM-0000", "SM-0001"}]
        self.assertEqual([entry["id"] for entry in entries], ["SM-0000", "SM-0001"])
        for entry in catalog["tests"] + catalog["campaignTests"]:
            if entry["id"] not in {"SM-0000", "SM-0001"}:
                (self.repo / entry["file"]).unlink()
        for entry, content in zip(entries, (SYNTHETIC_SETUP, SYNTHETIC_PRODUCT)):
            (self.repo / entry["file"]).write_text(content)
            entry["sourceSha256"] = file_digest(self.repo / entry["file"])
            if "sourceUuid" in entry:
                entry["sourceUuid"] = "00000000-0000-4000-8000-000000000022"
        catalog["tests"] = entries
        catalog["campaignTests"] = []
        catalog_path.write_text(json.dumps(catalog))
        probe = self.repo / "tests/web-pc/fixtures/native-probe.ts"
        probe.write_text(SYNTHETIC_PROBE)
        self.variant_helper = self.repo / "tests/web-pc/fixtures/native-variant-helper.ts"
        self.variant_helper.write_text(synthetic_helper("A"))
        self.product_spec = self.repo / entries[1]["file"]
        self.scope = [{"id": entry["id"], "file": entry["file"], "project": project}
                      for entry, project in zip(entries, ("setup-webkit", "webkit"))]
        self.commit_and_build("Synthetic loopback launch acceptance A")
        (self.repo / "private").symlink_to(self.data)
        (self.repo / "node_modules").symlink_to(ROOT / "node_modules")

    def commit_and_build(self, description):
        self.git("add", "--", "automation/catalog/web-pc.json", "tests/web-pc")
        self.git("commit", "--quiet", "-m", description)
        revision = self.git("rev-parse", "HEAD")
        build = self.command([
            sys.executable, "-IB", self.helper, "build", "--repo", self.repo, "--revision", revision,
            "--bun", self.bun, "--data-private", self.data, "--store", self.store,
        ], timeout=600)
        print(build.stderr, end="", flush=True)
        self.assertEqual(build.returncode, 0, build.stderr)
        output = json.loads(build.stdout)
        self.image = output["imageSha256"]
        self.receipt = json.loads(Path(output["receipt"]).read_bytes())
        self.admit(self.scope)
        print(json.dumps({"candidateRevision": self.revision, "syntheticRevision": revision,
                          "image": self.image, "receipt": self.receipt}, sort_keys=True), flush=True)

    def admit(self, scope):
        (self.store / "launch-admissions.json").write_text(json.dumps({
            "version": 1, "entries": [{"commit": self.receipt["commit"],
                                      "projectManifestSha256": self.receipt["projectManifestSha256"], "scope": scope}],
        }))

    def native_args(self, *args):
        return [sys.executable, "-IB", self.helper, "run", "--store", self.store, "--build", self.image, "--", *args]

    def start(self, args, cwd=None, env=None):
        output = self.owned / f"child-{len(self.children)}.log"
        print("+", shlex.join(map(str, args)), flush=True)
        with output.open("wb") as stream:
            child = subprocess.Popen(args, cwd=cwd, env=env or self.env, stdout=stream, stderr=subprocess.STDOUT)
        self.children.append(child)
        return child, output

    def wait_for(self, read, child=None, output=None, timeout=45):
        limit = time.monotonic() + timeout
        while time.monotonic() < limit:
            value = read()
            if value:
                return value
            if child is not None and child.poll() is not None:
                self.fail(f"Process exited {child.returncode}: {output.read_text(errors='replace')}")
            time.sleep(0.01)
        self.fail(f"Timed out waiting for fixture. {output.read_text(errors='replace') if output else ''}")

    def read_start(self, child, output):
        def read():
            for record in Path("/private/tmp").glob("r7-native-run-*/control/start.json"):
                try:
                    value = json.loads(record.read_text())
                except FileNotFoundError:
                    continue
                if value["imageSha256"] != self.image:
                    continue
                process = self.procs.image(value["pid"])
                if process is not None and process.parent == child.pid and process.image == value["bun"]:
                    args = self.procs.arguments(process.pid)
                    self.assertEqual(args[:5], (value["bun"], *self.host.bun_flags(Path(value["root"])),
                                                str(Path(value["root"]) / self.host.RUNNER)))
                    mount = Path(value["root"]).parent
                    attachment = self.host.owned_attachment(self.store / self.image / "image.dmg", mount, ENV,
                                                           by_mount=True)
                    if attachment:
                        self.scratch[record.parent.parent] = (mount, attachment[2], process)
                        self.assertEqual(record.parent.stat().st_mode & 0o777, 0o700)
                        value["control"] = str(record.parent)
                        value["device"] = attachment[1]
                        value["stDev"] = mount.stat().st_dev
                        value["coordinatorBirth"] = process.birth
                        value["coordinatorArgvPrefix"] = args[:5]
                        return value
        return self.wait_for(read, child, output)

    def phases(self):
        path = self.data / "runs/native-probe.jsonl"
        if not path.exists():
            return []
        rows = path.read_text().splitlines()
        return [json.loads(row) for row in rows if row.endswith("}")]

    def clear_probe(self, mode):
        (self.data / "runs/native-probe.jsonl").unlink(missing_ok=True)
        (self.data / "runs/released").unlink(missing_ok=True)
        (self.data / "runs/mode").write_text(mode)

    def operation_files(self):
        return set((self.data / "runs/run").glob("*/result.json"))

    def wait_result(self, before):
        return self.wait_for(lambda: next(iter(self.operation_files() - before), None))

    def read_receipt(self, control, name):
        path = control / name
        try:
            return json.loads(path.read_bytes()), path.stat().st_mtime_ns
        except FileNotFoundError:
            return None

    def save_evidence(self, label, start, request=None, confirmation=None, result=None, rows=()):
        safe_start = {key: value for key, value in start.items() if key != "nonce"}
        evidence = {"label": label, "start": safe_start, "request": request, "confirmation": confirmation,
                    "operation": str(result) if result else None, "rows": list(rows)}
        for name in ("request", "confirmation"):
            if evidence[name]:
                evidence[name] = {key: value for key, value in evidence[name].items() if key != "nonce"}
        encoded = json.dumps(evidence, sort_keys=True)
        for marker in self.secret_markers:
            self.assertNotIn(marker, encoded)
        print(encoded, flush=True)

    def assert_clean_launch(self, start):
        mount = Path(start["root"]).parent
        scratch = mount.parent
        self.assertFalse(scratch.exists(), f"owned scratch was retained: {scratch}")
        self.assertFalse(any(point.is_relative_to(scratch) for point in self.host.mountpoints()))
        self.assertIsNone(self.procs.image(start["pid"]))

    def finish_child(self, child, output, expected, timeout=45):
        self.assertEqual(child.wait(timeout=timeout), expected, output.read_text(errors="replace"))
        self.assert_no_secret(output.read_text(errors="replace"))

    def assert_no_secret(self, text):
        for marker in self.secret_markers:
            self.assertNotIn(marker, text)

    def remove_owned_scratch(self, scratch):
        if not scratch.exists():
            return
        mount, pairs, coordinator = self.scratch[scratch]
        active = self.procs.image(coordinator.pid)
        self.assertFalse(active and active.birth == coordinator.birth, f"Native fixture still active: {scratch}")
        self.host.require_no_nested_mounts(mount)
        self.host.detach_owned(self.store / self.image / "image.dmg", mount, ENV, pairs, by_mount=True)
        self.assertFalse(any(point.is_relative_to(scratch) for point in self.host.mountpoints()))
        shutil.rmtree(scratch)

    def clean_fixture(self):
        for child in getattr(self, "children", ()):
            if child.poll() is None:
                child.terminate()
                child.wait(timeout=40)
        for scratch in getattr(self, "scratch", {}):
            self.remove_owned_scratch(scratch)
        for item in plistlib.loads(subprocess.check_output([HDIUTIL, "info", "-plist"], env=ENV))["images"]:
            self.assertFalse(Path(item["image-path"]).is_relative_to(self.owned), f"Owned fixture mount still active: {self.owned}")
        shutil.rmtree(self.owned)
        print(f"Test fixture removed {self.owned}", flush=True)

    def check_worker(self, row, start, control):
        self.assertEqual(row["execPath"], start["bun"])
        self.assertEqual(row["cwd"], start["root"])
        self.assertEqual(row["flags"], list(self.host.bun_flags(Path(start["root"]))))
        self.assertEqual(row["transpiler"], "0")
        self.assertEqual(row["path"], ENV["PATH"])
        self.assertEqual(row["browserCache"], self.env["PLAYWRIGHT_BROWSERS_PATH"])
        self.assertEqual(row["leakedKeys"], [])
        self.assertTrue(all(Path(path).is_relative_to(control) for path in row["cache"].values()))
        self.assertTrue(all(Path(path).is_relative_to(Path(start["root"]) / "node_modules") for path in row["packages"]))
        if row["kind"] == "attempt":
            self.assertEqual(row["argv"], [start["bun"], start["worker"]])

    def assert_native_result(self, result, start, *, sealed, strict):
        header = result["nativeExecution"]
        self.assertEqual(header["operationId"], result["operationId"])
        self.assertEqual(header["launchRef"], start["launchRef"])
        self.assertEqual(header["sealed"], sealed)
        self.assertEqual(result["codeRevision"], self.receipt["commit"])
        for field in ("commit", "tree", "platform", "arch", "bunVersion", "imageSha256", "projectManifestSha256",
                      "depsManifestSha256", "bunSha256", "lockSha256"):
            self.assertEqual(header[field], self.receipt[field])
        self.assertEqual(header["playwrightVersion"], start["playwrightVersion"])
        inputs = {entry["id"]: entry for entry in header["inputs"]}
        for case, project in (("SM-0000", "setup-webkit"), ("SM-0001", "webkit")):
            pair = result["tests"][case][project]
            self.assertEqual(pair["classification"]["evidenceApplicable"], strict, pair["classification"])
            self.assertTrue(pair["attempts"])
            for attempt in pair["attempts"]:
                fact = attempt["evidence"]
                self.assertEqual(fact["revision"]["candidate"], self.receipt["commit"])
                self.assertEqual(fact["revision"]["confirmed"], self.receipt["commit"] if sealed else None)
                if sealed:
                    entry = inputs[case]
                    self.assertEqual(entry["sourceSha256"], file_digest(self.repo / entry["file"]))
                    self.assertEqual(fact["source"], {
                        "status": "verified", "basis": "immutable-native-image",
                        "expectedSha256": entry["sourceSha256"], "imageSourceSha256": entry["sourceSha256"],
                        "launchRef": header["launchRef"],
                    })
                else:
                    self.assertEqual(fact["source"]["status"], "unknown")

    def read_original_after_detach(self, result_file):
        original = result_file.read_bytes()
        archive = result_file.parent
        for phase in (archive / "phases").glob("*.json"):
            phase.unlink()
        (archive / "plan.json").unlink()
        script = """
import { readFileSync } from 'node:fs';
import { readSavedResult } from './automation/runner/saved-run-result';
const bytes = readFileSync(process.argv[1]);
const saved = readSavedResult(bytes, 'publication');
if (saved.kind !== 'v2' || saved.rawBytes !== bytes) process.exit(1);
console.log(JSON.stringify({ operationId: saved.result.operationId, sealed: saved.result.nativeExecution?.sealed,
  sha256: new Bun.CryptoHasher('sha256').update(bytes).digest('hex') }));
"""
        reply = subprocess.run([self.bun, "--no-env-file", "--eval", script, str(result_file)], cwd=self.repo,
                               env={**ENV, "R7_NO_DOTENV": "1", "BUN_RUNTIME_TRANSPILER_CACHE_PATH": "0"},
                               text=True, capture_output=True, timeout=20)
        self.assertEqual(reply.returncode, 0, reply.stderr)
        self.assertEqual(result_file.read_bytes(), original)
        readback = json.loads(reply.stdout)
        self.assertEqual(readback["operationId"], json.loads(original)["operationId"])
        self.assertEqual(readback["sha256"], hashlib.sha256(original).hexdigest())
        print(json.dumps({"detachedReader": readback}), flush=True)

    def test_normal_runner_diagnostics_pass_retry_and_controls(self):
        for options in (["--list", "--ids", "SM-0001", "--browsers", "webkit"], ["--check-env", "--browsers", "webkit"]):
            env = {**self.env, "BASE_URL": "a deliberately invalid ambient origin"}
            child, output = self.start(self.native_args(*options), env=env)
            start = self.read_start(child, output)
            self.finish_child(child, output, 0)
            self.assertEqual(self.operation_files(), set())
            self.assert_clean_launch(start)
            self.save_evidence(options[0], start)
        starts = []
        for mode, expected, retries in (("pass", 0, [0]), ("retry", 0, [0, 1]), ("fail", 1, [0, 1])):
            self.clear_probe(mode)
            if mode != "pass":
                (self.data / ".env.r7").write_text(self.dotenv.replace(" Dummy Peer ", " n2-dummy-peer-password "))
            before = self.operation_files()
            child, output = self.start(self.native_args("--ids", "SM-0001", "--browsers", "webkit", "--local"))
            start = self.read_start(child, output)
            starts.append(start)
            control = Path(start["control"])
            request, request_time = self.wait_for(lambda: self.read_receipt(control, "request.json"), child, output)
            confirmation, confirmation_time = self.wait_for(lambda: self.read_receipt(control, "confirmation.json"), child, output)
            result_file = self.wait_result(before)
            self.finish_child(child, output, expected)
            self.assert_clean_launch(start)
            self.assertLessEqual(request_time, confirmation_time)
            self.assertLessEqual(confirmation_time, result_file.stat().st_mtime_ns)
            result = json.loads(result_file.read_bytes())
            rows = self.phases()
            self.save_evidence(mode, start, request, confirmation, result_file,
                               [row for row in rows if row["kind"] == "attempt"])
            self.assertEqual(result["operationId"], request["operationId"])
            self.assertEqual(request["operationId"], confirmation["operationId"])
            self.assertEqual(confirmation["nonce"], start["nonce"])
            self.assertEqual(request["launchRef"], start["launchRef"])
            self.assertEqual(confirmation["imageSha256"], self.image)
            self.assert_native_result(result, start, sealed=True, strict=True)
            product = result["tests"]["SM-0001"]["webkit"]
            self.assertEqual(product["classification"]["outcome"], {"pass": "passed", "retry": "flaky", "fail": "failed"}[mode])
            self.assertEqual([attempt["retry"] for attempt in product["attempts"]], retries)
            state = json.loads((self.data / "auth/webkit/1.json").read_bytes())
            self.assertEqual(len(state["r7Binding"]), 64)
            self.assertTrue(any(c["name"] == "team-at" for c in state["cookies"]))
            self.assertEqual((self.repo / "private/auth/webkit/1.json").read_bytes(),
                             (self.data / "auth/webkit/1.json").read_bytes())
            self.assertEqual((self.repo / "private/runs/run" / result_file.parent.name / "result.json").read_bytes(),
                             result_file.read_bytes())
            discovery = [row for row in rows if row["kind"] == "loaded" and not row["primaryPresent"]]
            self.assertTrue(discovery)
            self.assertTrue(all(not row["peerPresent"] for row in discovery))
            attempts = [row for row in rows if row["kind"] == "attempt"]
            products = [item for item in attempts if item["project"] == "webkit"]
            self.assertEqual([item["retry"] for item in products], retries)
            self.assertEqual(len({item["pid"] for item in products}), len(retries))
            self.assertEqual(len({item["workerIndex"] for item in products}), len(retries))
            self.assertTrue(all(row["primaryConfigured"] for row in attempts))
            self.assertTrue(all(row["peerVisible"] == (mode == "pass") for row in attempts))
            for row in rows:
                self.check_worker(row, start, control)
            fresh_caches = {row["ppid"]: row["cache"]["HOME"] for row in attempts}
            self.assertEqual(len(set(fresh_caches.values())), 2)
            observed = {(row["phase"]["phase"], row["ppid"], row["pid"]) for row in attempts}
            confirmed = {(row["phase"], row["cliPid"], row["workerPid"]) for row in confirmation["workers"]}
            self.assertEqual(confirmed, observed)
            for archived in result_file.parent.rglob("*.json"):
                contents = archived.read_text()
                self.assert_no_secret(contents)
                self.assertNotIn("r7-native-source-v1", contents)
            archived_phases = [json.loads(path.read_bytes()) for path in (result_file.parent / "phases").glob("*.json")]
            self.assertTrue(all(fact["source"]["status"] == "unknown" and fact["revision"]["confirmed"] is None
                                for phase in archived_phases for fact in phase["attemptFacts"]))
            if mode != "pass":
                self.assertTrue(list(result_file.parent.rglob("*.png")))
            self.read_original_after_detach(result_file)
        for key in ("launchRef", "nonce", "control"):
            self.assertEqual(len({start[key] for start in starts}), len(starts))
        self.assertFalse((self.data / "runs/.runner-active").exists())

        before = self.operation_files()
        self.admit(self.scope[:1])
        refused = self.command(self.native_args("--ids", "SM-0001", "--browsers", "webkit", "--local"), env=self.env)
        self.assertEqual(refused.returncode, 1)
        self.assertIn("нет допуска для SM-0001", refused.stderr)
        self.assertEqual(self.operation_files(), before)
        (self.store / "launch-admissions.json").write_text('{"version":1,"entries":[]}')
        refused = self.command(self.native_args("--list", "--browsers", "webkit"), env=self.env)
        self.assertEqual(refused.returncode, 1)
        self.assertIn("No unique reviewed project admission", refused.stderr)
        self.admit(self.scope)
        self.exercise_locks_and_signals()
        self.exercise_host_loss()
        self.assertEqual({path.name for path in self.external.iterdir()}, {"bun", "preload.cjs"})

    def test_warmed_foreign_cache_cannot_supply_a_different_helper_or_spec(self):
        cache = self.external / "warmed-bun"
        cache.mkdir()
        self.assertGreater(self.product_spec.stat().st_size, 4096)
        self.assertGreater(self.variant_helper.stat().st_size, 4096)
        _, env = self.checkout_options()
        warm = subprocess.run([self.bun, "--no-env-file", self.repo / "node_modules/@playwright/test/cli.js",
                               "test", "--list", "--project=webkit", str(self.product_spec)],
                              cwd=self.repo, env={**env, "R7_NO_DOTENV": "1",
                              "BUN_RUNTIME_TRANSPILER_CACHE_PATH": str(cache)}, capture_output=True,
                              text=True, timeout=30)
        self.assertEqual(warm.returncode, 0, warm.stderr)
        entries = [path for path in cache.rglob("*") if path.is_file()]
        evidence = {token: [path.name for path in entries if token.encode() in path.read_bytes()]
                    for token in ("native-cache-helper-A", "native-cache-spec-A")}
        self.assertTrue(all(evidence.values()), evidence)
        print(json.dumps({"warmedForeignCache": evidence}), flush=True)
        original_cache = {path: file_digest(path) for path in entries}
        self.env["BUN_RUNTIME_TRANSPILER_CACHE_PATH"] = str(cache)

        def run_variant(label, helper, spec, expected, code=0):
            self.clear_probe("pass")
            (self.data / "runs/expected-helper").write_text(f"native-cache-helper-{expected}")
            (self.data / "runs/expected-spec").write_text(f"native-cache-spec-{spec}")
            before = self.operation_files()
            child, output = self.start(self.native_args("--ids", "SM-0001", "--browsers", "webkit", "--local"))
            start = self.read_start(child, output)
            control = Path(start["control"])
            request, _ = self.wait_for(lambda: self.read_receipt(control, "request.json"), child, output)
            confirmation, _ = self.wait_for(lambda: self.read_receipt(control, "confirmation.json"), child, output)
            result_file = self.wait_result(before)
            self.finish_child(child, output, code)
            self.assert_clean_launch(start)
            result = json.loads(result_file.read_bytes())
            self.assert_native_result(result, start, sealed=True, strict=True)
            pair = result["tests"]["SM-0001"]["webkit"]
            self.assertEqual(pair["classification"]["outcome"], "passed" if code == 0 else "failed")
            observed = {(row["kind"], row["variant"]) for row in self.phases() if "variant" in row}
            self.assertIn(("helper", f"native-cache-helper-{helper}"), observed)
            self.assertNotIn(("helper", "native-cache-helper-A" if helper == "B" else "native-cache-helper-B"), observed)
            if code == 0:
                self.assertIn(("spec", f"native-cache-spec-{spec}"), observed)
            else:
                self.assertTrue(list(result_file.parent.rglob("*.png")))
            self.save_evidence(label, start, request, confirmation, result_file)
            self.read_original_after_detach(result_file)
            self.assertFalse((self.data / "runs/.runner-active").exists())
            return result["nativeExecution"]["inputs"][1]["sourceSha256"]

        spec_a = file_digest(self.product_spec)
        helper_a = file_digest(self.variant_helper)
        self.assertEqual(run_variant("cache-A", "A", "A", "A"), spec_a)
        self.variant_helper.write_text(synthetic_helper("B"))
        helper_b = file_digest(self.variant_helper)
        self.assertNotEqual(helper_a, helper_b)
        self.commit_and_build("Synthetic loopback launch acceptance B changed helper")
        self.assertEqual(run_variant("cache-B", "B", "A", "B"), spec_a)
        self.assertEqual(run_variant("cache-B-expecting-A", "B", "A", "A", code=1), spec_a)
        self.assertEqual(file_digest(self.product_spec), spec_a)
        self.assertEqual(file_digest(self.variant_helper), helper_b)
        self.product_spec.write_text(SYNTHETIC_PRODUCT.replace("native-cache-spec-A", "native-cache-spec-C"))
        spec_c = file_digest(self.product_spec)
        self.assertNotEqual(spec_c, spec_a)
        catalog_path = self.repo / "automation/catalog/web-pc.json"
        catalog = json.loads(catalog_path.read_bytes())
        next(entry for entry in catalog["tests"] if entry["id"] == "SM-0001")["sourceSha256"] = spec_c
        catalog_path.write_text(json.dumps(catalog))
        self.commit_and_build("Synthetic loopback launch acceptance C changed spec")
        self.assertEqual(run_variant("cache-C-changed-spec", "B", "C", "B"), spec_c)
        self.assertEqual({path: file_digest(path) for path in cache.rglob("*") if path.is_file()}, original_cache)
        self.assertEqual(file_digest(self.product_spec), spec_c)
        self.assertEqual(file_digest(self.variant_helper), helper_b)

    def test_signal_while_waiting_for_host_confirmation(self):
        opts = ["--ids", "SM-0001", "--browsers", "webkit", "--local"]
        for sig, code in ((signal.SIGINT, 130), (signal.SIGTERM, 143)):
            with self.subTest(signal=sig.name):
                self.clear_probe("wait")
                before = self.operation_files()
                child, output = self.start(self.native_args(*opts))
                start = self.read_start(child, output)
                worker = self.wait_product(child, output)
                control = Path(start["control"])
                # Pause only the synthetic host we spawned, leaving the real Runner
                # able to finish its phases and wait for an intentionally delayed answer.
                supervisor = self.procs.image(child.pid)
                self.assertEqual(supervisor.parent, os.getpid())
                child.send_signal(signal.SIGSTOP)
                try:
                    (self.data / "runs/released").write_text("yes")
                    request, _ = self.wait_for(lambda: self.read_receipt(control, "request.json"), child, output)
                    self.assertIsNone(self.read_receipt(control, "confirmation.json"))
                    self.assertEqual(self.operation_files(), before)
                    coordinator = self.procs.image(start["pid"])
                    self.assertEqual((coordinator.parent, coordinator.birth, coordinator.image),
                                     (child.pid, start["coordinatorBirth"], start["bun"]))
                    os.kill(coordinator.pid, sig)
                    result_file = self.wait_result(before)
                finally:
                    current = self.procs.image(child.pid)
                    if current and current.birth == supervisor.birth and current.parent == os.getpid():
                        child.send_signal(signal.SIGCONT)
                self.finish_child(child, output, code)
                self.assert_clean_launch(start)
                self.assertFalse((self.data / "runs/.runner-active").exists())
                result = json.loads(result_file.read_bytes())
                actual = {key: result[key] for key in ("signal", "exitCode", "outcome", "finished")}
                print(json.dumps({"finalizationSignal": sig.name, "commandExit": child.returncode,
                                  "operationId": result["operationId"], "saved": actual}), flush=True)
                self.save_evidence("confirmation-wait-" + sig.name, start, request, result=result_file, rows=(worker,))
                self.assertEqual(actual, {"signal": sig.name, "exitCode": code, "outcome": "incomplete", "finished": False})
                self.assertEqual(result["operationId"], request["operationId"])
                self.assert_native_result(result, start, sealed=False, strict=False)
                self.assertIn(f"Прогон прерван сигналом {sig.name}.", result["diagnostics"])
                for case, project in (("SM-0000", "setup-webkit"), ("SM-0001", "webkit")):
                    self.assertEqual(result["tests"][case][project]["status"], "passed")
                    self.assertEqual([attempt["status"] for attempt in result["tests"][case][project]["attempts"]], ["passed"])


    def wait_product(self, child, output):
        return self.wait_for(lambda: next((row for row in self.phases() if row["kind"] == "attempt" and
                                          row["project"] == "webkit"), None), child, output)

    def checkout_options(self):
        env = {**self.env, "PATH": str(self.bun.parent) + ":" + ENV["PATH"]}
        for key in ("NODE_OPTIONS", "NODE_PATH", "BUN_OPTIONS", "PW_TEST_SOURCE_TRANSFORM",
                    "PW_TEST_SOURCE_TRANSFORM_SCOPE", "PWTEST_CACHE_DIR", "BUN_INSTALL_CACHE_DIR",
                    "BUN_RUNTIME_TRANSPILER_CACHE_PATH", "WK_CHECKOUT_PATH"):
            del env[key]
        return [self.repo / "run-tests", "--runtime", "native"], env

    def exercise_locks_and_signals(self):
        lock = self.data / "runs/.runner-active"
        opts = ["--ids", "SM-0001", "--browsers", "webkit", "--local"]
        checkout, env = self.checkout_options()
        self.clear_probe("wait")
        ordinary, ordinary_output = self.start([*checkout, *opts], env=env)
        worker = self.wait_product(ordinary, ordinary_output)
        owner = (lock / "owner").read_bytes()
        busy, busy_output = self.start(self.native_args(*opts))
        mounted_busy = self.read_start(busy, busy_output)
        self.finish_child(busy, busy_output, 75)
        self.assertEqual(owner, (lock / "owner").read_bytes())
        self.assert_clean_launch(mounted_busy)
        (self.data / "runs/released").write_text("yes")
        self.finish_child(ordinary, ordinary_output, 0)
        self.assertFalse(lock.exists())
        self.assertIsNone(self.procs.image(worker["pid"]))
        self.save_evidence("ordinary-lock-rejects-mounted", mounted_busy, rows=(worker,))

        for sig, code in ((signal.SIGINT, 130), (signal.SIGTERM, 143)):
            self.clear_probe("wait")
            before = self.operation_files()
            child, output = self.start(self.native_args(*opts))
            start = self.read_start(child, output)
            worker = self.wait_product(child, output)
            owner = (lock / "owner").read_bytes()
            if sig == signal.SIGINT:
                busy, busy_output = self.start([*checkout, *opts], env=env)
                self.finish_child(busy, busy_output, 75)
                self.assertEqual(owner, (lock / "owner").read_bytes())
            child.send_signal(sig)
            self.finish_child(child, output, code)
            result_file = self.wait_result(before)
            self.assertFalse(lock.exists())
            self.assertIsNone(self.procs.image(worker["pid"]))
            self.assertIsNone(self.procs.image(worker["ppid"]))
            self.assert_clean_launch(start)
            self.save_evidence(sig.name, start, result=result_file, rows=(worker,))

    def exercise_host_loss(self):
        self.clear_probe("wait")
        before = self.operation_files()
        child, output = self.start(self.native_args("--ids", "SM-0001", "--browsers", "webkit", "--local"))
        start = self.read_start(child, output)
        worker = self.wait_product(child, output)
        child.kill()  # This is the exact synthetic supervisor we spawned.
        self.finish_child(child, output, -signal.SIGKILL)
        began = time.monotonic()
        (self.data / "runs/released").write_text("yes")
        result_file = self.wait_result(before)
        self.assertLess(time.monotonic() - began, 20)
        result = json.loads(result_file.read_bytes())
        self.assertEqual(result["exitCode"], 0)
        self.assertEqual(result["outcome"], "passed")
        self.assert_native_result(result, start, sealed=False, strict=False)
        request = self.read_receipt(Path(start["control"]), "request.json")
        self.assertIsNotNone(request)
        self.assertIsNone(self.read_receipt(Path(start["control"]), "confirmation.json"))
        self.wait_for(lambda: self.procs.image(start["pid"]) is None)
        self.assertFalse((self.data / "runs/.runner-active").exists())
        self.assertIsNone(self.procs.image(worker["pid"]))
        self.assertIsNone(self.procs.image(worker["ppid"]))
        self.save_evidence("lost-supervisor", start, request[0], result=result_file, rows=(worker,))
        self.remove_owned_scratch(Path(start["control"]).parent)
        self.read_original_after_detach(result_file)


if __name__ == "__main__":
    unittest.main()
