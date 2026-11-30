import { execFile } from 'node:child_process';
import { readFile, readlink } from 'node:fs/promises';
import { isAbsolute } from 'node:path';
import { promisify } from 'node:util';

type ProcessImage = { pid: number; parentPid: number; birth: string; image: string };
type Snapshots = [ProcessImage[], ProcessImage[]];
const rosettaProcessImage = '/run/rosetta/rosetta';
export const rosettaImageLabel = 'rosetta';
const command = promisify(execFile);
const treeLimit = 64;
const treeDepth = 4;
const shellImages = new Set(['/bin/bash', '/usr/bin/bash', '/bin/dash', '/usr/bin/dash']);

function validPid(value: number): boolean {
  return Number.isSafeInteger(value) && value > 0;
}

async function linuxProcess(pid: number): Promise<ProcessImage | undefined> {
  try {
    const path = `/proc/${pid}`;
    const stat = await readFile(path + '/stat', 'utf8');
    const fields = stat.slice(stat.lastIndexOf(')') + 2).split(' ');
    if (!stat.startsWith(`${pid} (`) || fields[0] === 'Z' || !/^\d+$/.test(fields[19])) return;
    const image = await readlink(path + '/exe');
    if (!isAbsolute(image) || image.endsWith(' (deleted)')) return;
    return { pid, parentPid: Number(fields[1]), birth: fields[19], image };
  } catch { return undefined; }
}

async function linuxTree(root: number, descendants: boolean): Promise<ProcessImage[]> {
  const pending = [{ pid: root, depth: 0 }];
  const visited = new Set<number>();
  const tree: ProcessImage[] = [];
  for (const { pid, depth } of pending) {
    if (visited.has(pid) || pending.length > treeLimit) return [];
    visited.add(pid);
    const record = await linuxProcess(pid);
    if (!record) continue;
    tree.push(record);
    if (!descendants || depth >= treeDepth) continue;
    try {
      const childList = (await readFile(`/proc/${pid}/task/${pid}/children`, 'utf8')).trim();
      if (childList) for (const child of childList.split(/\s+/).map(Number)) {
        if (validPid(child)) pending.push({ pid: child, depth: depth + 1 });
      }
    } catch { /* A disappearing child cannot authenticate an immutable chain. */ }
  }
  return tree;
}

// The two snapshots are produced in one bounded helper invocation. No process arguments are read.
const darwinProbe = String.raw`
import ctypes as c, json, os, struct, sys
lib = c.CDLL('/usr/lib/libproc.dylib')
lib.proc_pidpath.argtypes = [c.c_int, c.c_void_p, c.c_uint32]
lib.proc_pidinfo.argtypes = [c.c_int, c.c_int, c.c_uint64, c.c_void_p, c.c_int]
lib.proc_listchildpids.argtypes = [c.c_int, c.c_void_p, c.c_int]
def tree(root, descendants):
    pending = [(root, 0)]
    visited, records = set(), []
    for pid, depth in pending:
        if pid in visited or len(pending) > 64:
            return []
        visited.add(pid)
        info, path = c.create_string_buffer(136), c.create_string_buffer(4096)
        if lib.proc_pidinfo(pid, 3, 0, info, len(info)) != len(info):
            continue
        ppid, = struct.unpack_from('=I', info.raw, 16)
        seconds, micros = struct.unpack_from('=QQ', info.raw, 120)
        if not seconds or lib.proc_pidpath(pid, path, len(path)) <= 0:
            continue
        image = os.fsdecode(path.value)
        if not os.path.isabs(image):
            continue
        records.append(dict(pid=pid, parentPid=ppid, birth=f'{seconds}:{micros}', image=image))
        if descendants and depth < 4:
            children = (c.c_int * 65)()
            count = lib.proc_listchildpids(pid, children, c.sizeof(children))
            if count < 0 or count >= len(children):
                return []
            pending.extend((child, depth + 1) for child in children[:count] if child > 0)
    return records
root, descendants = int(sys.argv[1]), sys.argv[2] == '1'
print(json.dumps([tree(root, descendants), tree(root, descendants)]))
`;

async function snapshots(pid: number, descendants: boolean): Promise<Snapshots> {
  if (process.platform === 'linux') return [await linuxTree(pid, descendants), await linuxTree(pid, descendants)];
  if (process.platform !== 'darwin') return [[], []];
  const { stdout } = await command('/usr/bin/python3', ['-I', '-c', darwinProbe, String(pid), descendants ? '1' : '0'], {
    timeout: 1_000, maxBuffer: 96 * 1024, killSignal: 'SIGKILL',
    env: { PATH: '/usr/bin:/bin' },
  });
  return JSON.parse(stdout);
}

function sameProcess(first: ProcessImage, next: ProcessImage | undefined): boolean {
  return !!next && first.pid === next.pid && first.parentPid === next.parentPid &&
    first.birth === next.birth && first.image === next.image;
}

function selectBrowserProcess(
  launchPid: number, expectedImages: readonly string[], wrapped: boolean, [first, next]: Snapshots,
): { process: ProcessImage } | { emulator: typeof rosettaImageLabel } | undefined {
  const current = new Map(next.map(entry => [entry.pid, entry]));
  const stable = new Map(first.filter(entry => sameProcess(entry, current.get(entry.pid))).map(entry => [entry.pid, entry]));
  const root = stable.get(launchPid);
  if (!root) return;
  if (root.image === rosettaProcessImage) return { emulator: rosettaImageLabel };
  if (expectedImages.includes(root.image)) return { process: root };
  if (!wrapped || !shellImages.has(root.image)) return;

  const candidates = first.filter(entry => expectedImages.includes(entry.image) && stable.get(entry.pid));
  const matches = candidates.filter(entry => {
    let parent = entry.parentPid;
    for (let depth = 0; depth < treeDepth; depth++) {
      if (parent === root.pid) return true;
      parent = stable.get(parent)?.parentPid ?? -1;
    }
    return false;
  });
  // An unstable candidate under this launch is ambiguous even if another still appears valid.
  return matches.length === 1 && next.filter(entry => expectedImages.includes(entry.image)).length === 1 &&
    first.filter(entry => expectedImages.includes(entry.image)).length === 1 ? { process: matches[0] } : undefined;
}

export async function confirmBrowserProcessImage(
  launchPid: number, expectedImages: readonly string[], wrapped: boolean,
  read = snapshots, readMetadata?: (image: ProcessImage) => Promise<void>,
): Promise<ReturnType<typeof selectBrowserProcess>> {
  if (!validPid(launchPid) || !expectedImages.length) return;
  const first = selectBrowserProcess(launchPid, expectedImages, wrapped, await read(launchPid, wrapped));
  if (!readMetadata || !first || 'emulator' in first) return first;
  await readMetadata(first.process);
  const next = selectBrowserProcess(launchPid, expectedImages, wrapped, await read(launchPid, wrapped));
  if (next && 'process' in next && sameProcess(first.process, next.process)) return next;
}
