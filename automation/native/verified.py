"""Build and run verified native Runner images on macOS arm64."""

import argparse
from collections import Counter, deque
from contextlib import contextmanager
import ctypes as c
import errno
import hashlib
import io
import json
import os
from pathlib import Path
import platform
import secrets
import plistlib
import re
import shutil
import signal
import stat
import struct
import subprocess
import sys
import tarfile
import tempfile
import time
from typing import NamedTuple
import uuid


GIT = "/usr/bin/git"
HDIUTIL = "/usr/bin/hdiutil"
PYTHON = "/usr/bin/python3"
SYSTEM_PATH = "/usr/bin:/bin:/usr/sbin:/sbin"
TOOLCHAIN_PATH = Path(__file__).with_name("toolchain.json")
NATIVE_CONFIG = "automation/native/bunfig.toml"
NATIVE_TOOLCHAIN = "automation/native/toolchain.json"
CATALOG = "automation/catalog/web-pc.json"
CATALOG_ID = re.compile(r"(SM|RG)-[0-9]{4}")
SHA256 = re.compile(r"[0-9a-f]{64}")
GIT_SHA = re.compile(r"[0-9a-f]{40}(?:[0-9a-f]{24})?")
PACKAGES = ("@playwright/test", "playwright", "playwright-core")
RUNNER = "automation/runner/run.ts"
STOCK_CONFIG = "playwright.config.ts"
STOCK_WORKER = "lib/worker/workerProcessEntry.js"
UUID = re.compile(r"[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}")
PROJECT = re.compile(r"(?:setup-)?(?:chrome|edge|firefox|webkit|yandex|chromium)")
PHASE = re.compile(r"setup-(?:chrome|edge|firefox|webkit|yandex|chromium)|products-[0-9]{4,}")
RESERVED_ROOTS = {"node_modules", "runtime", "private"}
deferred_interrupts = None


class BuildError(Exception):
    pass


class BuildInterrupted(Exception):
    def __init__(self, signum=signal.SIGINT):
        self.signum = signum


class ProcessCleanupError(Exception):
    pass


def require(condition, reason):
    if not condition:
        raise BuildError(reason)


@contextmanager
def defer_interrupts():
    """Record cancellation while establishing or releasing process ownership."""
    global deferred_interrupts
    previous = deferred_interrupts
    interruption = []
    deferred_interrupts = interruption
    try:
        yield interruption
    finally:
        deferred_interrupts = previous
        if previous is not None:
            previous.extend(interruption)

def terminate_command(child):
    if child.returncode is not None:
        return
    group = child.pid
    try:
        # A new session gives the child its own group. Signal it before reaping
        # the leader so its PID cannot be reused for a different group.
        try:
            os.killpg(group, signal.SIGKILL)
        except ProcessLookupError:
            pass
        deadline = time.monotonic() + 5
        child.wait(timeout=5)
        while True:
            try:
                os.killpg(group, 0)
            except ProcessLookupError:
                return
            if time.monotonic() >= deadline:
                raise ProcessCleanupError(f"Own process group {group} still present after cancellation")
            time.sleep(0.01)
    except (OSError, subprocess.TimeoutExpired) as error:
        raise ProcessCleanupError(f"Could not confirm process group {group} stopped: {error}") from error


def invoke(args, *, env, cwd=None, timeout=30, input_bytes=None):
    child = None
    try:
        with defer_interrupts() as interruption:
            child = subprocess.Popen(
                args, cwd=cwd, env=env, start_new_session=True,
                stdin=subprocess.PIPE if input_bytes is not None else subprocess.DEVNULL,
                stdout=subprocess.PIPE, stderr=subprocess.PIPE,
            )
        if interruption:
            raise BuildInterrupted(interruption[0])
        stdout, stderr = child.communicate(input_bytes, timeout=timeout)
    except BaseException as error:
        if child is not None:
            with defer_interrupts():
                terminate_command(child)
        if isinstance(error, subprocess.TimeoutExpired):
            raise BuildError(f"{Path(args[0]).name} timed out after {timeout}s") from error
        raise
    finally:
        if child is not None:
            for stream in (child.stdin, child.stdout, child.stderr):
                if stream is not None:
                    stream.close()
    if child.returncode:
        reason = stderr.decode(errors="replace").strip()
        raise BuildError(f"{Path(args[0]).name} exited {child.returncode}: {reason}")
    return stdout


def hash_stream(stream):
    digest = hashlib.sha256()
    for block in iter(lambda: stream.read(1024 * 1024), b""):
        digest.update(block)
    return digest.hexdigest()


def file_sha(path):
    with path.open("rb") as stream:
        return hash_stream(stream)


def json_bytes(value):
    return json.dumps(value, sort_keys=True, ensure_ascii=True, separators=(",", ":")).encode()


def manifest_sha(entries):
    return hashlib.sha256(json_bytes(entries)).hexdigest()


def checked_path(name):
    parts = name.split("/")
    require(all(part and part not in {".", ".."} and part.casefold() != ".git" for part in parts),
            f"Unsafe path: {name!r}")
    return parts


def inventory_path(entries, name):
    """Resolve exact names and internal aliases as on the case-sensitive image."""
    pending = deque(name.split("/"))
    resolved = []
    followed = 0
    while pending:
        component = pending.popleft()
        if component in {"", "."}:
            continue
        if component == "..":
            require(resolved, f"Link escapes inventory: {name}")
            resolved.pop()
            continue
        resolved.append(component)
        entry = entries.get("/".join(resolved))
        require(entry is not None, f"Missing inventory path: {name}")
        if entry["kind"] == "symlink":
            followed += 1
            require(followed <= 40, f"Link cycle or excess indirection: {name}")
            resolved.pop()
            target = entry["target"]
            require(target and not target.startswith("/") and "\0" not in target, f"Link escapes inventory: {name}")
            pending.extendleft(reversed(target.split("/")))
        elif pending:
            require(entry["kind"] == "dir", f"Non-directory in inventory path: {name}")
    return "/".join(resolved)


def verify_links(entries):
    for name, entry in entries.items():
        if entry["kind"] == "symlink":
            inventory_path(entries, name)


def git_project(repo, revision, archive, env):
    def git(*args, input_bytes=None):
        return invoke([GIT, "-C", repo, *args], env=env, timeout=90, input_bytes=input_bytes)

    require(GIT_SHA.fullmatch(revision), "Revision must be a full Git commit SHA")
    commit = git("rev-parse", "--verify", revision + "^{commit}").decode().strip()
    require(commit == revision, "Revision must identify a commit")
    tree = git("rev-parse", "--verify", commit + "^{tree}").decode().strip()

    entries = {}
    blobs = {}
    catalog = None
    for row in git("ls-tree", "-r", "-t", "-z", tree).split(b"\0")[:-1]:
        descriptor, name_bytes = row.split(b"\t", 1)
        mode, kind, oid = descriptor.decode("ascii").split(" ")
        name = os.fsdecode(name_bytes)
        require(checked_path(name)[0] not in RESERVED_ROOTS, f"Reserved project path: {name}")
        require(name not in entries, f"Duplicate Git path: {name}")
        if (mode, kind) == ("040000", "tree"):
            entries[name] = {"kind": "dir"}
        else:
            require(kind == "blob" and mode in {"100644", "100755", "120000"},
                    f"Unsupported Git entry: {name}")
            entries[name] = {"kind": "symlink"} if mode == "120000" else {
                "kind": "file", "executable": mode == "100755",
            }
            blobs.setdefault(oid, []).append(name)

    ids = list(blobs)
    for start in range(0, len(ids), 64):
        batch = ids[start:start + 64]
        data = io.BytesIO(git("cat-file", "--batch", input_bytes=("\n".join(batch) + "\n").encode()))
        for oid in batch:
            header = data.readline().decode("ascii").split()
            require(len(header) == 3 and header[:2] == [oid, "blob"], f"Missing Git blob: {oid}")
            size = int(header[2])
            content = data.read(size)
            require(len(content) == size and data.read(1) == b"\n", f"Short Git blob: {oid}")
            sha256 = hashlib.sha256(content).hexdigest()
            for name in blobs[oid]:
                entry = entries[name]
                if entry["kind"] == "symlink":
                    entry["target"] = os.fsdecode(content)
                else:
                    entry["sha256"] = sha256
                    if name == CATALOG:
                        catalog = json.loads(content)
        require(not data.read(1), "Unexpected Git batch response")

    verify_links(entries)
    catalog_cases = verify_catalog(catalog, entries)
    git("archive", "--format=tar", f"--output={archive}", commit)
    return commit, tree, entries, catalog_cases


def verify_catalog(catalog, entries):
    require(isinstance(catalog, dict) and all(
        isinstance(catalog.get(section), list) for section in ("tests", "campaignTests")
    ), "Missing or malformed catalog")
    cases = {}
    files = set()
    for record in catalog["tests"] + catalog["campaignTests"]:
        require(isinstance(record, dict), "Malformed catalog entry")
        case_id, name, sha256 = (record.get(field) for field in ("id", "file", "sourceSha256"))
        require(isinstance(case_id, str) and CATALOG_ID.fullmatch(case_id), "Invalid catalog ID")
        role = "setup" if case_id == "SM-0000" else "smoke" if case_id.startswith("SM-") else "regress"
        suffix = "setup" if role == "setup" else "spec"
        pattern = rf"tests/web-pc/{role}/{case_id}-[^/]+\.{suffix}\.ts"
        require(isinstance(name, str) and re.fullmatch(pattern, name), f"Invalid catalog path: {case_id}")
        require(case_id not in cases and name not in files, f"Duplicate catalog case or path: {case_id}")
        entry = entries.get(name)
        require(entry is not None and entry["kind"] == "file" and entry["sha256"] == sha256,
                f"Catalog source mismatch: {case_id} {name}")
        cases[case_id] = {"file": name, "sourceSha256": sha256}
        files.add(name)
    return cases


def compare_manifest(expected, actual, label):
    for name in sorted(expected.keys() | actual.keys()):
        if expected.get(name) != actual.get(name):
            action = "extra" if name not in expected else "missing" if name not in actual else "changed"
            raise BuildError(f"{label}: {action} {name}")


def extract_archive(archive, expected, payload):
    """Compare every member before materializing the checked Git tree."""
    with tarfile.open(archive, "r:") as source:
        actual = {}
        members = source.getmembers()
        for member in members:
            name = member.name
            checked_path(name)
            require(name not in actual, f"Duplicate archive entry: {name}")
            if member.isdir():
                actual[name] = {"kind": "dir"}
            elif member.issym():
                actual[name] = {"kind": "symlink", "target": member.linkname}
            else:
                require(member.type in (tarfile.REGTYPE, tarfile.AREGTYPE), f"Unsupported archive entry: {name}")
                with source.extractfile(member) as stream:
                    actual[name] = {
                        "kind": "file",
                        "executable": bool(member.mode & 0o111),
                        "sha256": hash_stream(stream),
                    }
        compare_manifest(expected, actual, "Git/archive mismatch")
        payload.mkdir()
        for member in sorted(members, key=lambda member: (member.name.count("/"), member.name)):
            target = payload / member.name
            try:
                if member.isdir():
                    target.mkdir()
                elif member.issym():
                    target.symlink_to(member.linkname)
                else:
                    with source.extractfile(member) as stream, target.open("xb") as output:
                        shutil.copyfileobj(stream, output)
                    target.chmod(0o755 if expected[member.name]["executable"] else 0o644)
            except FileExistsError as error:
                raise BuildError(f"Staging path collision: {member.name}") from error


def disk_manifest(root, device=None):
    metadata = root.lstat()
    require(stat.S_ISDIR(metadata.st_mode), f"Not a regular directory: {root.name}")
    require(device is None or metadata.st_dev == device, f"Directory is on a different device: {root.name}")
    entries = {}
    directories = [root]
    while directories:
        directory = directories.pop()
        for path in directory.iterdir():
            name = path.relative_to(root).as_posix()
            checked_path(name)
            metadata = path.lstat()
            require(device is None or metadata.st_dev == device, f"Entry is on a different device: {name}")
            mode = metadata.st_mode
            if stat.S_ISDIR(mode):
                entries[name] = {"kind": "dir"}
                directories.append(path)
            elif stat.S_ISLNK(mode):
                entries[name] = {"kind": "symlink", "target": os.readlink(path)}
            elif stat.S_ISREG(mode):
                entries[name] = {"kind": "file", "executable": bool(mode & 0o111), "sha256": file_sha(path)}
            else:
                raise BuildError(f"Unsupported filesystem entry: {name}")
    return entries


def stage_dependencies(payload, source_bun, pins, env, project):
    source_state = source_bun.lstat()
    require(stat.S_ISREG(source_state.st_mode) and source_state.st_mode & 0o111,
            "Bun must be a regular executable file")
    bun_sha = pins["bun"]["sha256"]
    require(file_sha(source_bun) == bun_sha, "Bun SHA-256 differs from trusted pin")
    require(project.get(NATIVE_TOOLCHAIN, {}).get("kind") == "file" and
            json.loads((payload / NATIVE_TOOLCHAIN).read_bytes()) == pins, "Committed toolchain differs from trusted pin")
    require(project.get(NATIVE_CONFIG, {}).get("kind") == "file" and
            (payload / NATIVE_CONFIG).read_bytes() == b'[install]\nauto = "disable"\n',
            "Committed Bun config must disable auto-install")
    require(project.get("bun.lock", {}).get("kind") == "file", "Missing regular bun.lock")
    require(project.get("package.json", {}).get("kind") == "file", "Missing regular package.json")
    lock_sha = project["bun.lock"]["sha256"]

    bundled = payload / "runtime/bin/bun"
    bundled.parent.mkdir(parents=True)
    shutil.copyfile(source_bun, bundled)
    bundled.chmod(0o755)
    require(file_sha(bundled) == bun_sha, "Copied Bun SHA-256 differs from trusted pin")
    version = invoke([bundled, "--version"], env=env, cwd=payload).decode().strip()
    require(version == pins["bun"]["version"], "Bun version differs from trusted pin")

    try:
        install = invoke([
            bundled, "--no-env-file", f"--config={payload / NATIVE_CONFIG}", "install", "--frozen-lockfile",
        ], env=env, cwd=payload, timeout=180)
    except BuildError as error:
        raise BuildError(f"frozen install rejected: {error}") from error
    print(install.decode(errors="replace").strip(), file=sys.stderr, flush=True)
    lock = payload / "bun.lock"
    require(stat.S_ISREG(lock.lstat().st_mode) and file_sha(lock) == lock_sha, "frozen lock changed")
    deps_root = payload / "node_modules"
    dependencies = disk_manifest(deps_root)
    verify_links(dependencies)
    packages = {}
    for name in PACKAGES:
        package = inventory_path(dependencies, name)
        require(dependencies.get(package, {}).get("kind") == "dir", f"Package must be a directory: {name}")
        metadata = inventory_path(dependencies, f"{name}/package.json")
        require(dependencies.get(metadata, {}).get("kind") == "file", f"Missing package metadata: {name}")
        info = json.loads((deps_root / metadata).read_bytes())
        require(info.get("name") == name and info.get("version") == pins["playwright"], f"Package pin mismatch: {name}")
        packages[name] = {"root": f"node_modules/{package}", "version": info["version"]}
    cli = inventory_path(dependencies, "@playwright/test/cli.js")
    require(dependencies.get(cli, {}).get("kind") == "file", "Missing stock Playwright CLI")
    return dependencies, packages


def image_info(args, env, timeout=30):
    return plistlib.loads(invoke([HDIUTIL, *args], env=env, timeout=timeout))


def entity_pairs(entities):
    require(isinstance(entities, list), "Invalid hdiutil device list")
    pairs = set()
    for entry in entities:
        require(isinstance(entry, dict), "Invalid hdiutil device entry")
        device, point = entry.get("dev-entry"), entry.get("mount-point")
        require(isinstance(device, str) and bool(device) and (point is None or isinstance(point, str)),
                "Invalid hdiutil device or mountpoint")
        pairs.add((device, point))
    return pairs


def owned_attachment(image, mount, env, *, by_mount=False):
    """Find only this invocation's image and exact mountpoint in hdiutil's table."""
    return find_attachment(image, mount, image_info(["info", "-plist"], env)["images"], by_mount=by_mount)


def find_attachment(image, mount, images, *, by_mount):
    matches = [item for item in images if item.get("image-path") == str(image)]
    if by_mount:
        matches = [item for item in matches if any(entry.get("mount-point") == str(mount)
                                                    for entry in item["system-entities"])]
    if not matches:
        return None
    require(len(matches) == 1, f"Ambiguous attachment for image {image}")
    attachment = matches[0]
    pairs = entity_pairs(attachment["system-entities"])
    disk = mounted_disk(pairs, str(mount))
    require(disk is not None, f"Cannot establish own device and mountpoint for {image}")
    return attachment, disk, pairs


def mounted_disk(pairs, mountpoint):
    disks = [device for device, _ in pairs if re.fullmatch(r"/dev/disk[0-9]+", device)]
    slices = [device for device, point in pairs if point == mountpoint]
    if (len(disks) == 1 and len(slices) == 1 and
            re.fullmatch(re.escape(disks[0]) + r"(?:s[0-9]+)?", slices[0]) and
            {point for _, point in pairs if point} == {mountpoint}):
        return disks[0]
    return None


def check_mounted_payload(image, mount, expected, env, attach_pairs, *, by_mount=False):
    owned = owned_attachment(image, mount, env, by_mount=by_mount)
    require(owned is not None, "Own image is absent from hdiutil info")
    attachment, _, pairs = owned
    require(pairs == attach_pairs, "hdiutil attach/info mismatch")
    require(attachment.get("writeable") is False and not any(
        field.startswith("shadow") for field in attachment
    ), "Attachment is writable or has a shadow")
    require(os.statvfs(mount).f_flag & os.ST_RDONLY, "Mount is writable")
    require(not (mount / "PAYLOAD").exists(), "Mount does not provide case-sensitive lookup")
    compare_manifest(expected, disk_manifest(mount / "payload", device=mount.stat().st_dev),
                     "Mounted payload mismatch")


def detach_owned(image, mount, env, attach_pairs, *, by_mount=False):
    owned = owned_attachment(image, mount, env, by_mount=by_mount)
    if owned is not None:
        _, disk, pairs = owned
        require(attach_pairs is None or attach_pairs == pairs, f"Own attachment changed: {image}")
        invoke([HDIUTIL, "detach", disk], env=env, timeout=30)
        require(owned_attachment(image, mount, env, by_mount=by_mount) is None, f"Image still attached: {image}")
    require(not mount.is_mount(), f"Mountpoint still active: {mount}")


def data_targets(data_private, store):
    private = data_private.resolve(strict=True)
    store_ancestors = set()
    for path in (store, *store.parents):
        try:
            metadata = path.stat()
        except FileNotFoundError:
            continue
        store_ancestors.add((metadata.st_dev, metadata.st_ino))
    targets = {}
    for name in ("auth", "runs"):
        target = private / name
        metadata = target.lstat()
        require(stat.S_ISDIR(metadata.st_mode), f"Missing physical data directory: {target}")
        require((metadata.st_dev, metadata.st_ino) not in store_ancestors, f"Store overlaps writable data: {target}")
        targets[name] = str(target)
    return targets


def publish_build(pending, store, receipt, manifests):
    image_sha = receipt["imageSha256"]
    (pending / "manifest.json").write_bytes(json_bytes(manifests))
    (pending / "build.json").write_bytes(json_bytes(receipt))
    destination = store / image_sha
    try:
        pending.rename(destination)
    except OSError as error:
        if error.errno not in {errno.EEXIST, errno.ENOTEMPTY}:
            raise
        artifacts = [destination / name for name in ("build.json", "manifest.json", "image.dmg")]
        require(destination.is_dir() and not destination.is_symlink() and
                all(stat.S_ISREG(artifact.lstat().st_mode) for artifact in artifacts),
                "Store already has a conflicting build entry: expected three regular files")
        prior_receipt, prior_manifest, prior_image = artifacts
        require(prior_receipt.read_bytes() == json_bytes(receipt) and
                prior_manifest.read_bytes() == json_bytes(manifests) and file_sha(prior_image) == image_sha,
                "Store already has a conflicting build entry")
    return {"imageSha256": image_sha, "receipt": str(destination / "build.json")}


@contextmanager
def build_scratch():
    scratch = Path(tempfile.mkdtemp(prefix="r7-native-stage-", dir="/private/tmp"))
    clean = True
    try:
        yield scratch
    except ProcessCleanupError:
        clean = False
        print(f"Retained scratch for process cleanup: {scratch}", file=sys.stderr, flush=True)
        raise
    finally:
        if clean:
            shutil.rmtree(scratch)


def assembled_payload(project, deps, pins, targets):
    return {
        **project,
        "node_modules": {"kind": "dir"},
        **{f"node_modules/{name}": entry for name, entry in deps.items()},
        "runtime": {"kind": "dir"},
        "runtime/bin": {"kind": "dir"},
        "runtime/bin/bun": {"kind": "file", "executable": True, "sha256": pins["bun"]["sha256"]},
        "private": {"kind": "dir"},
        **{f"private/{name}": {"kind": "symlink", "target": target} for name, target in targets.items()},
    }


def build(repo, revision, bun, data_private, store):
    pins = json.loads(TOOLCHAIN_PATH.read_bytes())
    require((platform.system().lower(), platform.machine()) == (pins["platform"], pins["arch"]),
            "Native builds require darwin/arm64")
    require(SHA256.fullmatch(pins["bun"]["sha256"]), "Invalid trusted Bun digest")
    store = store.resolve()
    targets = data_targets(data_private, store)
    store.mkdir(mode=0o700, parents=True, exist_ok=True)
    require(not (store.stat().st_mode & 0o077), f"Build store is not private: {store}")

    with build_scratch() as scratch:
        for directory in ("home", "tmp", "cache", "stage"):
            (scratch / directory).mkdir()
        env = {
            "PATH": SYSTEM_PATH, "HOME": str(scratch / "home"), "TMPDIR": str(scratch / "tmp"),
            "BUN_INSTALL_CACHE_DIR": str(scratch / "cache"), "PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD": "1",
            "GIT_CONFIG_GLOBAL": "/dev/null", "GIT_CONFIG_NOSYSTEM": "1", "GIT_NO_REPLACE_OBJECTS": "1",
        }
        archive = scratch / "project.tar"
        commit, tree, project, cases = git_project(repo, revision, archive, env)
        archive_sha = file_sha(archive)
        payload = scratch / "stage/payload"
        extract_archive(archive, project, payload)
        compare_manifest(project, disk_manifest(payload), "Staged project mismatch")
        deps, packages = stage_dependencies(payload, bun, pins, env, project)
        expected = assembled_payload(project, deps, pins, targets)
        (payload / "private").mkdir()
        for name, target in targets.items():
            (payload / "private" / name).symlink_to(target, target_is_directory=True)
        compare_manifest(expected, disk_manifest(payload), "Assembled payload mismatch")

        pending = Path(tempfile.mkdtemp(prefix=".r7-native-entry-", dir=store))
        image = pending / "image.dmg"
        mount = pending / "mount"
        clean = True
        try:
            mount.mkdir()
            invoke([HDIUTIL, "create", "-srcfolder", payload.parent, "-format", "UDRO",
                    "-fs", "Case-sensitive HFS+", "-volname", pending.name[1:], image], env=env, timeout=120)
            image.chmod(0o600)
            image_sha = file_sha(image)
            require(image_info(["imageinfo", "-plist", image], env).get("Format") == "UDRO",
                    "Image format is not UDRO")
            attach_pairs = None
            try:
                attached = image_info([
                    "attach", "-readonly", "-nobrowse", "-noautoopen", "-mountpoint", mount, "-plist", image,
                ], env, timeout=120)
                attach_pairs = entity_pairs(attached["system-entities"])
                check_mounted_payload(image, mount, expected, env, attach_pairs)
            finally:
                clean = False
                detach_owned(image, mount, env, attach_pairs)
                clean = True
            mount.rmdir()
            require(file_sha(image) == image_sha, "Image SHA-256 changed during validation")
            print(f"Verified read-only UDRO payload: {len(expected)} entries. Own attachment detached.",
                  file=sys.stderr, flush=True)
            manifests = {"project": project, "deps": deps, "payload": expected, "catalog": cases}
            receipt = {
                "version": 1, "commit": commit, "tree": tree, "archiveSha256": archive_sha,
                "lockSha256": project["bun.lock"]["sha256"], "projectManifestSha256": manifest_sha(project),
                "depsManifestSha256": manifest_sha(deps), "bunSha256": pins["bun"]["sha256"],
                "assembledManifestSha256": manifest_sha(expected), "imageSha256": image_sha,
                "platform": pins["platform"], "arch": pins["arch"], "bunVersion": pins["bun"]["version"],
                "packages": packages, "dataTargets": targets,
            }
            return publish_build(pending, store, receipt, manifests)
        except ProcessCleanupError:
            clean = False
            raise
        finally:
            if clean:
                if pending.exists():
                    shutil.rmtree(pending)
            else:
                print(f"Retained scratch for mount cleanup: {pending}", file=sys.stderr, flush=True)


def read_record(path, limit=8 * 1024 * 1024):
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    with os.fdopen(fd, "rb") as stream:
        metadata = os.fstat(stream.fileno())
        require(stat.S_ISREG(metadata.st_mode) and metadata.st_size <= limit,
                f"Expected a regular receipt: {path.name}")
        return json.load(stream)


def write_record(path, value):
    fd, temporary = tempfile.mkstemp(prefix=".record-", dir=path.parent)
    try:
        with os.fdopen(fd, "wb") as stream:
            stream.write(json_bytes(value))
        os.link(temporary, path)  # Atomic publication without replacing a previous record.
    finally:
        os.unlink(temporary)


def identity(metadata):
    return metadata.st_dev, metadata.st_ino


def check_run_image(image, digest, expected_identity):
    metadata = image.lstat()
    require(stat.S_ISREG(metadata.st_mode) and identity(metadata) == expected_identity and
            file_sha(image) == digest and identity(image.lstat()) == expected_identity,
            "Build image changed or has the wrong SHA-256")


def load_admission(store, receipt, catalog):
    policy = read_record(store / "launch-admissions.json")
    require(policy.get("version") == 1 and isinstance(policy.get("entries"), list),
            "Malformed native launch admissions")
    admissions = [entry for entry in policy["entries"]
                  if entry.get("commit") == receipt["commit"] and
                  entry.get("projectManifestSha256") == receipt["projectManifestSha256"]]
    require(len(admissions) == 1, "No unique reviewed project admission for this build")
    scope = admissions[0].get("scope")
    require(isinstance(scope, list), "Malformed reviewed launch scope")
    seen = set()
    for pair in scope:
        require(isinstance(pair, dict) and set(pair) == {"id", "file", "project"},
                "Malformed reviewed launch pair")
        case_id, file, project = pair["id"], pair["file"], pair["project"]
        require(case_id in catalog and catalog[case_id]["file"] == file and PROJECT.fullmatch(project) and
                (case_id == "SM-0000") == project.startswith("setup-") and (case_id, project) not in seen,
                "Invalid or duplicate reviewed launch pair")
        seen.add((case_id, project))
    return scope


def load_run_build(store, digest, pins):
    require(SHA256.fullmatch(digest), "Build must be a lowercase image SHA-256")
    require(stat.S_ISDIR(store.lstat().st_mode) and not (store.stat().st_mode & 0o077),
            "Native build store is not private")
    entry = store / digest
    require(stat.S_ISDIR(entry.lstat().st_mode), "Build entry must be a direct directory")
    image = entry / "image.dmg"
    image_identity = identity(image.lstat())
    check_run_image(image, digest, image_identity)
    receipt = read_record(entry / "build.json")
    manifests = read_record(entry / "manifest.json")
    require(receipt.get("version") == 1 and receipt.get("imageSha256") == digest and
            receipt.get("platform") == pins["platform"] and receipt.get("arch") == pins["arch"] and
            receipt.get("bunSha256") == pins["bun"]["sha256"] and receipt.get("bunVersion") == pins["bun"]["version"] and
            all(GIT_SHA.fullmatch(receipt[key]) for key in ("commit", "tree")) and
            SHA256.fullmatch(receipt["archiveSha256"]), "Build receipt does not match image or trusted toolchain")
    project, deps, payload, catalog = (manifests[key] for key in ("project", "deps", "payload", "catalog"))
    for entries, field in ((project, "projectManifestSha256"), (deps, "depsManifestSha256"),
                           (payload, "assembledManifestSha256")):
        require(manifest_sha(entries) == receipt.get(field), f"Build manifest digest mismatch: {field}")
    require(project["bun.lock"]["sha256"] == receipt["lockSha256"], "Build lock digest mismatch")

    targets = receipt["dataTargets"]
    data_private = Path(targets["auth"]).parent
    require(data_targets(data_private, store) == targets, "Build data targets are not physical siblings")
    for name in project:
        require(checked_path(name)[0] not in RESERVED_ROOTS, "Build project overlaps runtime or writable data")
    verify_links(project)
    verify_links(deps)
    compare_manifest(assembled_payload(project, deps, pins, targets), payload, "Build payload composition mismatch")
    scope = load_admission(store, receipt, catalog)
    return image, image_identity, receipt, manifests, scope


def run_inputs(root, pins, receipt, manifests):
    project, deps = manifests["project"], manifests["deps"]
    for entry in ("run-tests", RUNNER, STOCK_CONFIG, "automation/runner/failure-reporter.ts", NATIVE_TOOLCHAIN,
                  NATIVE_CONFIG, CATALOG):
        require(project.get(entry, {}).get("kind") == "file", f"Missing regular launch entry: {entry}")
    require(project["run-tests"]["executable"], "Build wrapper is not executable")
    require(json.loads((root / NATIVE_TOOLCHAIN).read_bytes()) == pins and
            (root / NATIVE_CONFIG).read_bytes() == b'[install]\nauto = "disable"\n',
            "Image toolchain or Bun config differs from the accepted pins")
    actual_catalog = verify_catalog(json.loads((root / CATALOG).read_bytes()), project)
    require(actual_catalog == manifests["catalog"], "Build catalog differs from the mounted project")
    require(set(receipt["packages"]) == set(PACKAGES), "Malformed Playwright package pins")
    roots = {}
    modules = root / "node_modules"
    for name in (*PACKAGES, "dotenv"):
        path = inventory_path(deps, name)
        require(deps[path]["kind"] == "dir" and (modules / path).resolve(strict=True) == modules / path,
                f"Invalid package root: {name}")
        metadata = inventory_path(deps, f"{name}/package.json")
        require(deps[metadata]["kind"] == "file" and Path(metadata).parent == Path(path),
                f"Package metadata is not inside the pinned root: {name}")
        values = json.loads((modules / metadata).read_bytes())
        require(values["name"] == name, f"Package name differs: {name}")
        if name in PACKAGES:
            require(receipt["packages"][name] == {"root": f"node_modules/{path}", "version": pins["playwright"]} and
                    values["version"] == pins["playwright"], f"Playwright package pin differs: {name}")
        roots[name] = modules / path
    cli = roots["@playwright/test"] / "cli.js"
    worker = roots["playwright"] / STOCK_WORKER
    for entry in (cli, worker):
        require(deps.get(entry.relative_to(modules).as_posix(), {}).get("kind") == "file",
                "Missing canonical stock CLI or worker entry")
    return cli, worker, roots


class DarwinMount(c.Structure):
    # Darwin arm64 struct statfs (64-bit inode variant, sys/mount.h).
    _fields_ = [("block_size", c.c_uint32), ("io_size", c.c_int32), ("counts", c.c_uint64 * 5),
                ("fsid", c.c_int32 * 2), ("fields", c.c_uint32 * 4), ("type", c.c_char * 16),
                ("point", c.c_char * 1024), ("device", c.c_char * 1024), ("reserved", c.c_uint32 * 8)]


def mount_table():
    getmntinfo = c.CDLL(None, use_errno=True).getmntinfo
    getmntinfo.argtypes = [c.POINTER(c.POINTER(DarwinMount)), c.c_int]
    records = c.POINTER(DarwinMount)()
    count = getmntinfo(c.byref(records), 2)  # MNT_NOWAIT; use the live kernel mount table.
    require(count > 0, "Could not read the macOS mount table")
    return [(Path(os.fsdecode(records[index].point)), os.fsdecode(records[index].device)) for index in range(count)]


def mountpoints():
    return [point for point, _ in mount_table()]


def require_no_nested_mounts(root, own_mount=None):
    require(not any(point not in {root, own_mount} and point.is_relative_to(root) for point in mountpoints()),
            "Unexpected nested mount in native payload")


def check_data_links(root, targets, scratch):
    private = root / "private"
    require(stat.S_ISDIR(private.lstat().st_mode), "Image private directory is not a physical directory")
    require(data_targets(Path(targets["auth"]).parent, scratch) == targets, "Native data or control targets changed")
    for name, target in targets.items():
        require(os.readlink(private / name) == target, f"Incorrect direct {name} data target")


def check_launch_mount(image, image_identity, digest, mount, fd, manifests, targets, scratch, env, attached):
    require(identity(os.fstat(fd)) == identity(mount.lstat()) and os.fstatvfs(fd).f_flag & os.ST_RDONLY,
            "Lost or replaced the live read-only mount handle")
    require_no_nested_mounts(mount)
    devices = [device for point, device in mount_table() if point == mount]
    require(len(devices) == 1 and (devices[0], str(mount)) in attached,
            "Attachment differs from the kernel mount table")
    require(image_info(["imageinfo", "-plist", image], env).get("Format") == "UDRO", "Launch image is not UDRO")
    check_run_image(image, digest, image_identity)
    check_mounted_payload(image, mount, manifests["payload"], env, attached, by_mount=True)
    check_data_links(mount / "payload", targets, scratch)


class ProcessImage(NamedTuple):
    pid: int
    parent: int
    birth: tuple
    image: str


class DarwinProcesses:
    def __init__(self):
        self.lib = c.CDLL("/usr/lib/libproc.dylib")
        self.lib.proc_pidinfo.argtypes = [c.c_int, c.c_int, c.c_uint64, c.c_void_p, c.c_int]
        self.lib.proc_pidpath.argtypes = [c.c_int, c.c_void_p, c.c_uint32]
        self.lib.proc_listchildpids.argtypes = [c.c_int, c.c_void_p, c.c_int]
        self.sysctl = c.CDLL(None).sysctl
        self.sysctl.argtypes = [c.POINTER(c.c_int), c.c_uint, c.c_void_p, c.POINTER(c.c_size_t),
                                c.c_void_p, c.c_size_t]

    def process_state(self, pid):
        info = c.create_string_buffer(136)
        if self.lib.proc_pidinfo(pid, 3, 0, info, len(info)) != len(info):
            return None
        status, actual, parent = struct.unpack_from("=III", info.raw, 8)
        birth = struct.unpack_from("=QQ", info.raw, 120)
        if status != 5 and actual == pid and birth[0]:
            return parent, birth
        return None

    def generation(self, pid):
        state = self.process_state(pid)
        return state[1] if state else None

    def image(self, pid):
        state = self.process_state(pid)
        path = c.create_string_buffer(4096)
        if state and self.lib.proc_pidpath(pid, path, len(path)) > 0:
            image = os.fsdecode(path.value)
            if os.path.isabs(image):
                return ProcessImage(pid, *state, image)
        return None

    def children(self, pid):
        pids = (c.c_int * 129)()
        count = self.lib.proc_listchildpids(pid, pids, c.sizeof(pids))
        return pids[:count] if 0 <= count < len(pids) else ()

    def arguments(self, pid):
        # KERN_PROCARGS2 begins with argc, the exec path and a NUL-padded argv.
        # Consume only argc strings. Never decode, retain or emit the environment.
        mib = (c.c_int * 3)(1, 49, pid)
        data = c.create_string_buffer(1024 * 1024)
        size = c.c_size_t(len(data))
        if self.sysctl(mib, len(mib), data, c.byref(size), None, 0) != 0 or size.value < 5:
            return ()
        raw = data[:size.value]
        argc, = struct.unpack_from("=i", raw)
        if argc < 1 or argc > 256:
            return ()
        return tuple(os.fsdecode(arg) for arg in raw[4:].partition(b"\0")[2].lstrip(b"\0").split(b"\0", argc)[:argc])


class LaunchProcesses:
    def __init__(self, pid, bun, reader):
        self.pid = pid
        self.bun = str(bun)
        self.reader = reader
        self.previous = {}
        self.owned = {}
        self.ambiguous = set()
        self.observed = {}

    def sample(self):
        current = {}
        pending = deque([(self.pid, os.getpid(), 0)])
        while pending and len(current) < 256:
            pid, parent, depth = pending.popleft()
            if pid in current:
                continue
            process = self.reader.image(pid)
            if process is None or process.parent != parent:
                continue
            current[pid] = process
            prior = self.owned.get(pid)
            if prior and prior.birth != process.birth:
                self.ambiguous.add(pid)
            self.owned[pid] = process
            if depth < 5:
                pending.extend((child, pid, depth + 1) for child in self.reader.children(pid) if child > 0)
            if (depth <= 2 and pid not in self.ambiguous and self.previous.get(pid) == process and
                    process.image == self.bun and (depth == 0 or parent in self.observed) and pid not in self.observed):
                args = self.reader.arguments(pid)
                if args and self.reader.image(pid) == process:
                    self.observed[pid] = process, args
        self.previous = current

    def live(self):
        for pid, previous in self.owned.items():
            birth = self.reader.generation(pid)
            # This generation is still ours even after exec or reparenting.
            if birth == previous.birth:
                yield pid, birth

    def matches(self, pid, parent, prefix, *, current=False):
        if pid in self.ambiguous or pid not in self.observed:
            return None
        process, args = self.observed[pid]
        if process.parent == parent and args[:len(prefix)] == prefix and (
                not current or self.reader.image(pid) == process):
            return args
        return None


def bun_flags(root):
    return "--no-install", "--no-env-file", "--config=" + str(root / NATIVE_CONFIG)


def start_envelope(start):
    return {key: start[key] for key in ("version", "nonce", "launchRef", "pid")}


def valid_pid(value):
    return type(value) is int and value > 0


def confirm_request(request, start, processes):
    envelope = start_envelope(start)
    require(all(request.get(key) == value for key, value in envelope.items()) and type(request.get("pid")) is int,
            "Native launch request does not match its own coordinator")
    operation = request.get("operationId")
    phases = request.get("phases")
    require(isinstance(operation, str) and UUID.fullmatch(operation) and isinstance(phases, list) and phases,
            "Malformed native operation or phases")
    root, coordinator = Path(start["root"]), start["pid"]
    prefix = (start["bun"], *bun_flags(root))
    require(processes.matches(coordinator, os.getpid(), (*prefix, str(root / RUNNER)), current=True),
            "Coordinator runtime or generation was not observed")
    workers = []
    used_pids, used_phases = {coordinator}, set()
    matched = False
    for phase in phases:
        phase_name, cli, claimed = phase.get("phase"), phase.get("cliPid"), phase.get("workerPids")
        require(isinstance(phase_name, str) and PHASE.fullmatch(phase_name) and phase_name not in used_phases and
                valid_pid(cli) and cli not in used_pids and isinstance(claimed, list) and
                all(valid_pid(pid) for pid in claimed) and len(claimed) == len(set(claimed)) and
                cli not in claimed and not used_pids.intersection(claimed), "Malformed or duplicate phase process")
        used_phases.add(phase_name)
        used_pids.update([cli, *claimed])
        args = processes.matches(cli, coordinator, (*prefix, start["cli"], "test", "--config=" + str(root / STOCK_CONFIG)))
        if args is None:
            continue
        test_lists = [arg.removeprefix("--test-list=") for arg in args if arg.startswith("--test-list=")]
        require(len(test_lists) == 1, "Observed CLI has no unique phase test list")
        test_list = Path(test_lists[0])
        require(test_list.parent.parent == root / "private/runs/run" and
                test_list.parent.name.endswith("_" + operation) and
                test_list.name == f"playwright-{phase_name}.txt", "Observed CLI belongs to a different operation or phase")
        matched = True
        for pid in claimed:
            if processes.matches(pid, cli, (*prefix, start["worker"])):
                workers.append({"phase": phase_name, "cliPid": cli, "workerPid": pid})
    require(matched, "No CLI was observed for this native operation")
    return {**envelope, "operationId": operation, "imageSha256": start["imageSha256"], "workers": workers}


def browser_cache():
    value = os.environ.get("PLAYWRIGHT_BROWSERS_PATH")
    path = Path(value) if value is not None else Path.home() / "Library/Caches/ms-playwright"
    require(path.is_absolute(), "PLAYWRIGHT_BROWSERS_PATH must name an absolute installed browser cache")
    path = path.resolve(strict=True)
    require(stat.S_ISDIR(path.lstat().st_mode), "Playwright browser cache must be a physical directory")
    return path


def native_environment(control, browser_path, nonce):
    paths = {}
    for name in ("home", "tmp", "pw-cache", "bun-cache"):
        path = control / name
        path.mkdir(mode=0o700)
        paths[name] = str(path)
    allowed = {"BASE_URL", "CORP_LOGIN_HOST", "JUXT_TOKEN", "JUXT_TOKEN_CODEX", "R7_NO_DOTENV",
               "R7_YANDEX_EXECUTABLE"}
    allowed.update(f"R7_USER{role}_{field}" for role in (1, 2, 3) for field in ("LOGIN", "PASSWORD", "FULL_NAME"))
    return {
        **{key: os.environ[key] for key in allowed if key in os.environ},
        "PATH": SYSTEM_PATH, "HOME": paths["home"], "TMP": paths["tmp"], "TEMP": paths["tmp"],
        "TMPDIR": paths["tmp"], "PWTEST_CACHE_DIR": paths["pw-cache"], "BUN_INSTALL_CACHE_DIR": paths["bun-cache"],
        "BUN_RUNTIME_TRANSPILER_CACHE_PATH": "0", "PLAYWRIGHT_BROWSERS_PATH": str(browser_path),
        "R7_NATIVE_CONTROL": str(control), "R7_NATIVE_NONCE": nonce,
    }


EXEC_BARRIER = """
import os, sys
fd = int(sys.argv[1])
ready = os.read(fd, 1)
os.close(fd)
if ready != b'1':
    sys.exit(1)
os.execv(sys.argv[2], sys.argv[2:])
"""


def signal_owned(processes, signum):
    for pid, birth in reversed(list(processes.live())):
        if processes.reader.generation(pid) != birth:
            continue
        try:
            os.kill(pid, signum)
        except ProcessLookupError:
            pass


def stop_remaining(child, processes, signum):
    if child.poll() is None:
        child.send_signal(signum)
    deadline = time.monotonic() + 25
    while child.poll() is None and time.monotonic() < deadline:
        processes.sample()
        time.sleep(0.02)
    if child.poll() is None:
        # The unreaped direct child cannot have been replaced by another process.
        child.kill()
        child.wait(timeout=5)
    for remaining_signal, budget in ((None, 0.3), (signal.SIGTERM, 1), (signal.SIGKILL, 3)):
        if remaining_signal is not None:
            signal_owned(processes, remaining_signal)
        deadline = time.monotonic() + budget
        while time.monotonic() < deadline:
            if not any(processes.live()):
                return
            time.sleep(0.02)
    if any(processes.live()):
        raise ProcessCleanupError("Own native processes are still active")


def supervise(root, control, env, start, args, signals, final_snapshot):
    reader = DarwinProcesses()
    barrier_read, barrier_write = os.pipe()
    child = None
    try:
        try:
            child = subprocess.Popen([PYTHON, "-IB", "-c", EXEC_BARRIER, str(barrier_read),
                                      root / "run-tests", "--runtime", "native", *args],
                                     cwd=root, env=env, pass_fds=(barrier_read,), start_new_session=True)
            processes = LaunchProcesses(child.pid, start["bun"], reader)
            start["pid"] = child.pid
            if not signals:
                write_record(control / "start.json", start)
                os.write(barrier_write, b"1")
        finally:
            os.close(barrier_read)
            os.close(barrier_write)

        seen_request = False
        while child.poll() is None and not signals:
            processes.sample()
            if not seen_request and (control / "request.json").exists():
                seen_request = True
                try:
                    candidate = confirm_request(read_record(control / "request.json"), start, processes)
                    final_snapshot()
                    if not signals and processes.matches(child.pid, os.getpid(),
                            (start["bun"], *bun_flags(root), str(root / RUNNER)), current=True):
                        write_record(control / "confirmation.json", candidate)
                except (BuildError, OSError, ValueError, KeyError, TypeError, AttributeError) as error:
                    print(f"Native launch confirmation unavailable: {error}", file=sys.stderr, flush=True)
            time.sleep(0.01)
    finally:
        if child is not None:
            try:
                stop_remaining(child, processes, signals[0] if signals else signal.SIGTERM)
            except (OSError, subprocess.TimeoutExpired) as error:
                raise ProcessCleanupError("Could not confirm native subprocess cleanup") from error
    code = child.returncode
    return 128 + signals[0] if signals else 128 - code if code < 0 else code


def attachment_inventory(env):
    images = image_info(["info", "-plist"], env)["images"]
    require(isinstance(images, list), "Invalid hdiutil attachment inventory")
    for item in images:
        require(isinstance(item, dict) and isinstance(item.get("image-path"), str),
                "Invalid hdiutil attachment entry")
        entity_pairs(item.get("system-entities"))
    return images


def attachment_devices(images):
    return {device for item in images for device, _ in entity_pairs(item["system-entities"])}


def same_image_pairs(images, image):
    return [frozenset(entity_pairs(item["system-entities"])) for item in images if item["image-path"] == str(image)]


def sorted_pairs(pairs):
    return sorted(pairs, key=lambda pair: (pair[0], pair[1] or ""))


def attachment_resources(pairs):
    resources = set()
    for device, point in pairs:
        disk = re.fullmatch(r"(/dev/disk[0-9]+)(?:s[0-9]+)*", device)
        resources.add(disk[1] if disk else device)
        if point:
            resources.add(point)
    return resources


def independent_mount(pairs, inventory, own_resources):
    points = {point for _, point in pairs if point}
    if len(points) != 1:
        return False
    point, = points
    disk = mounted_disk(pairs, point)
    resources = attachment_resources(pairs)
    return (disk is not None and resources == {disk, point} and not resources.intersection(own_resources) and
            sum(bool(resources.intersection(other)) for other in inventory) == 1)


def native_attachment(image, mount, env, reported, before, cleanup):
    observed = attachment_inventory(env)
    previous = same_image_pairs(before, image)
    current = same_image_pairs(observed, image)
    cleanup["observedAttachments"] = [sorted_pairs(pairs) for pairs in current]
    introduced = Counter(current) - Counter(previous)
    owned = find_attachment(image, mount, observed, by_mount=True)
    observed_resources = [attachment_resources(entity_pairs(item["system-entities"])) for item in observed]
    reported_resources = attachment_resources(reported or ())
    disk = None

    if owned is None:
        require(not any(reported_resources.intersection(other) for other in observed_resources),
                "New image device has no uniquely owned mountpoint")
    else:
        _, disk, pairs = owned
        resources = attachment_resources(pairs)
        before_resources = attachment_resources(pair for item in before for pair in entity_pairs(item["system-entities"]))
        require(not resources.intersection(before_resources), "Native attachment uses a pre-existing device")
        require(reported is None or reported == pairs, "Native attachment changed before detach")
        require(sum(bool(resources.intersection(other)) for other in observed_resources) == 1,
                "Native image attachment is ambiguous")
        introduced -= Counter([frozenset(pairs)])

    if introduced:
        reported_disk = mounted_disk(reported or (), str(mount))
        require(reported_disk is not None and reported_resources == {reported_disk, str(mount)} and all(
            independent_mount(pairs, observed_resources, reported_resources) for pairs in introduced),
            "Native image attachment is ambiguous" if owned else "New image device has no uniquely owned mountpoint")
    return disk


def cleanup_native_run(scratch, image, digest, mount, env, before, attached, fd, attempted, launch_error):
    cleanup = {
        "version": 1, "state": "retained", "image": str(image), "mount": str(mount), "imageSha256": digest,
        "attachPairs": sorted_pairs(attached or ()),
        "beforeAttachments": [sorted_pairs(pairs) for pairs in same_image_pairs(before, image)],
        "observedAttachments": None,
    }
    if launch_error is not None:
        cleanup["launchError"] = str(launch_error)
    try:
        require(not isinstance(launch_error, ProcessCleanupError),
                "Retained attachment because native processes could still own it")
        require_no_nested_mounts(scratch, mount if attempted else None)
        if fd is not None:
            require(identity(os.fstat(fd)) == identity(mount.lstat()), "Native mount changed before cleanup")
            os.close(fd)
            fd = None
        if attempted:
            disk = native_attachment(image, mount, env, attached, before, cleanup)
            if disk is not None:
                invoke([HDIUTIL, "detach", disk], env=env, timeout=30)
                require(native_attachment(image, mount, env, attached, before, cleanup) is None,
                        "Native image is still attached")
        require(not any(point == scratch or point.is_relative_to(scratch) for point in mountpoints()),
                "Native scratch still contains an active mount")
        shutil.rmtree(scratch)
    except (BuildError, BuildInterrupted, ProcessCleanupError, OSError, ValueError, KeyError, TypeError,
            AttributeError, subprocess.TimeoutExpired) as error:
        if fd is not None:
            try:
                os.close(fd)
            except OSError:
                pass
        cleanup["reason"] = (f"Interrupted by {signal.Signals(error.signum).name}"
                             if isinstance(error, BuildInterrupted) else str(error))
        write_record(scratch / "cleanup.json", cleanup)
        raise ProcessCleanupError(f"Native cleanup retained {scratch}: {cleanup['reason']}") from error


def run(store, digest, args):
    pins = json.loads(TOOLCHAIN_PATH.read_bytes())
    require((platform.system().lower(), platform.machine()) == (pins["platform"], pins["arch"]),
            "Native runs require darwin/arm64")
    store = store.resolve(strict=True)
    image, image_identity, receipt, manifests, scope = load_run_build(store, digest, pins)
    browser_path = browser_cache()
    targets = receipt["dataTargets"]
    data_private = Path(targets["auth"]).parent
    require(data_targets(data_private, browser_path) == targets, "Browser cache overlaps writable data")
    system = {"PATH": SYSTEM_PATH}
    with defer_interrupts() as signals:
        scratch = Path(tempfile.mkdtemp(prefix="r7-native-run-", dir="/private/tmp"))
        mount, control = scratch / "mount", scratch / "control"
        attached, fd, attempted = None, None, False
        before = []
        try:
            try:
                mount.mkdir(mode=0o700)
                control.mkdir(mode=0o700)
                nonce = secrets.token_hex(32)
                require(data_targets(data_private, scratch) == targets, "Control overlaps writable data")
                env = native_environment(control, browser_path, nonce)
                require(image_info(["imageinfo", "-plist", image], system).get("Format") == "UDRO",
                        "Launch image is not UDRO")
                before = attachment_inventory(system)
                if signals:
                    raise BuildInterrupted(signals[0])
                attempted = True
                response = image_info(["attach", "-readonly", "-nobrowse", "-noautoopen", "-mountpoint", mount,
                                       "-plist", image], system, timeout=120)
                attached = entity_pairs(response["system-entities"])
                require(not attachment_devices(before).intersection(device for device, _ in attached),
                        "hdiutil attach returned a pre-existing device")
                fd = os.open(mount, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)

                def snapshot():
                    check_launch_mount(image, image_identity, digest, mount, fd, manifests, targets, scratch, system, attached)

                snapshot()
                root = mount / "payload"
                cli, worker, package_roots = run_inputs(root, pins, receipt, manifests)
                start = {
                    "version": 1, "nonce": nonce, "launchRef": str(uuid.uuid4()), "root": str(root),
                    "bun": str(root / "runtime/bin/bun"), "cli": str(cli), "worker": str(worker),
                    "scope": [{**pair, "sourceSha256": manifests["catalog"][pair["id"]]["sourceSha256"]}
                              for pair in scope],
                    "browserCache": str(browser_path), "imageSha256": digest, "dataTargets": targets,
                    **{key: receipt[key] for key in ("commit", "tree", "platform", "arch", "bunVersion", "bunSha256",
                                                    "projectManifestSha256", "depsManifestSha256", "lockSha256")},
                    "playwrightVersion": pins["playwright"],
                    "packageRoots": {name: str(path) for name, path in package_roots.items()},
                }
                if signals:
                    raise BuildInterrupted(signals[0])
                code = supervise(root, control, env, start, args, signals, snapshot)
            finally:
                cleanup_native_run(scratch, image, digest, mount, system, before, attached, fd, attempted, sys.exc_info()[1])
        except (BuildError, BuildInterrupted, ProcessCleanupError, OSError, ValueError, KeyError, TypeError,
                AttributeError, subprocess.TimeoutExpired) as error:
            if not signals:
                raise
            if not isinstance(error, BuildInterrupted):
                print(f"Native run interrupted: {error}", file=sys.stderr, flush=True)
        return 128 + signals[0] if signals else code


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    build_parser = commands.add_parser("build", help="build and verify a read-only image")
    build_parser.add_argument("--repo", type=Path, required=True)
    build_parser.add_argument("--revision", required=True)
    build_parser.add_argument("--bun", type=Path, required=True)
    build_parser.add_argument("--data-private", type=Path, required=True)
    build_parser.add_argument("--store", type=Path, required=True)
    run_parser = commands.add_parser("run", help="run the ordinary Runner from an admitted read-only image")
    run_parser.add_argument("--store", type=Path, required=True)
    run_parser.add_argument("--build", required=True)
    run_parser.add_argument("runner_args", nargs=argparse.REMAINDER)
    args = parser.parse_args()
    try:
        if args.command == "run":
            require(args.runner_args[:1] == ["--"], "Separate Runner arguments with --")
            return run(args.store, args.build, args.runner_args[1:])
        print(json.dumps(build(args.repo, args.revision, args.bun, args.data_private, args.store)))
    except (BuildError, ProcessCleanupError, OSError, ValueError, KeyError, TypeError, AttributeError,
            tarfile.TarError, plistlib.InvalidFileException, subprocess.TimeoutExpired) as error:
        print(f"Native {args.command} failed: {error}", file=sys.stderr)
        return 1
    except (BuildInterrupted, KeyboardInterrupt) as error:
        print(f"Native {args.command} interrupted", file=sys.stderr)
        return 128 + error.signum if args.command == "run" and isinstance(error, BuildInterrupted) else 130
    return 0


def terminate(signum, _frame):
    if deferred_interrupts is not None:
        deferred_interrupts.append(signum)
        return
    raise BuildInterrupted(signum)


if __name__ == "__main__":
    signal.signal(signal.SIGINT, terminate)
    signal.signal(signal.SIGTERM, terminate)
    sys.exit(main())
