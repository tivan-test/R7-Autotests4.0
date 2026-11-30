"""Build a native Runner image from a specific Git commit on macOS arm64."""

import argparse
from collections import deque
from contextlib import contextmanager
import errno
import hashlib
import io
import json
import os
from pathlib import Path
import platform
import plistlib
import re
import shutil
import signal
import stat
import subprocess
import sys
import tarfile
import tempfile
import time


GIT = "/usr/bin/git"
HDIUTIL = "/usr/bin/hdiutil"
SYSTEM_PATH = "/usr/bin:/bin:/usr/sbin:/sbin"
TOOLCHAIN_PATH = Path(__file__).with_name("toolchain.json")
NATIVE_CONFIG = "automation/native/bunfig.toml"
NATIVE_TOOLCHAIN = "automation/native/toolchain.json"
CATALOG = "automation/catalog/web-pc.json"
CATALOG_ID = re.compile(r"(SM|RG)-[0-9]{4}")
SHA256 = re.compile(r"[0-9a-f]{64}")
GIT_SHA = re.compile(r"[0-9a-f]{40}(?:[0-9a-f]{24})?")
PACKAGES = ("@playwright/test", "playwright", "playwright-core")
RESERVED_ROOTS = {"node_modules", "runtime", "private"}
deferred_interrupts = None


class BuildError(Exception):
    pass


class BuildInterrupted(Exception):
    pass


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
    deferred_interrupts = []
    try:
        yield deferred_interrupts
    finally:
        deferred_interrupts = previous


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
            raise BuildInterrupted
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
    return {(entry["dev-entry"], entry.get("mount-point")) for entry in entities}


def owned_attachment(image, mount, env):
    """Find only this invocation's image and exact mountpoint in hdiutil's table."""
    mounts = image_info(["info", "-plist"], env)["images"]
    matches = [item for item in mounts if item.get("image-path") == str(image)]
    if not matches:
        return None
    require(len(matches) == 1, f"Ambiguous attachment for image {image}")
    attachment = matches[0]
    pairs = entity_pairs(attachment["system-entities"])
    disks = [device for device, _ in pairs if re.fullmatch(r"/dev/disk[0-9]+", device)]
    slices = [device for device, mountpoint in pairs if mountpoint == str(mount)]
    require(len(disks) == 1 and len(slices) == 1 and
            re.fullmatch(re.escape(disks[0]) + r"(?:s[0-9]+)?", slices[0]) and
            {point for _, point in pairs if point} == {str(mount)},
            f"Cannot establish own device and mountpoint for {image}")
    return attachment, disks[0], pairs


def check_mounted_payload(image, mount, expected, env, attach_pairs):
    owned = owned_attachment(image, mount, env)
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


def detach_owned(image, mount, env, attach_pairs):
    owned = owned_attachment(image, mount, env)
    if owned is not None:
        _, disk, pairs = owned
        require(attach_pairs is None or attach_pairs == pairs, f"Own attachment changed: {image}")
        invoke([HDIUTIL, "detach", disk], env=env, timeout=30)
        require(owned_attachment(image, mount, env) is None, f"Image still attached: {image}")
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
        expected = {
            **project,
            "node_modules": {"kind": "dir"},
            **{f"node_modules/{name}": entry for name, entry in deps.items()},
            "runtime": {"kind": "dir"},
            "runtime/bin": {"kind": "dir"},
            "runtime/bin/bun": {"kind": "file", "executable": True, "sha256": pins["bun"]["sha256"]},
            "private": {"kind": "dir"},
        }
        (payload / "private").mkdir()
        for name, target in targets.items():
            (payload / "private" / name).symlink_to(target, target_is_directory=True)
            expected[f"private/{name}"] = {"kind": "symlink", "target": target}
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


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    build_parser = commands.add_parser("build", help="build and verify a read-only image")
    build_parser.add_argument("--repo", type=Path, required=True)
    build_parser.add_argument("--revision", required=True)
    build_parser.add_argument("--bun", type=Path, required=True)
    build_parser.add_argument("--data-private", type=Path, required=True)
    build_parser.add_argument("--store", type=Path, required=True)
    args = parser.parse_args()
    try:
        print(json.dumps(build(args.repo, args.revision, args.bun, args.data_private, args.store)))
    except (BuildError, ProcessCleanupError, OSError, ValueError, tarfile.TarError,
            plistlib.InvalidFileException) as error:
        print(f"Native build failed: {error}", file=sys.stderr)
        return 1
    except (BuildInterrupted, KeyboardInterrupt):
        print("Native build interrupted", file=sys.stderr)
        return 130
    return 0


def terminate(signum, _frame):
    if deferred_interrupts is not None:
        deferred_interrupts.append(signum)
        return
    raise BuildInterrupted


if __name__ == "__main__":
    signal.signal(signal.SIGINT, terminate)
    signal.signal(signal.SIGTERM, terminate)
    sys.exit(main())
