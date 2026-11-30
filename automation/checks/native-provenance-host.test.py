"""Host tests for the Git, installer, and image boundaries of native build."""

import hashlib
import importlib.util
import json
import os
from pathlib import Path
import plistlib
import shutil
import signal
import subprocess
import sys
import tempfile
import time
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


if __name__ == "__main__":
    unittest.main()
