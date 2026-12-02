import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, readdirSync, readlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const projectRoots = ['automation', 'docker', 'tests', 'bun.lock', 'package.json',
  'playwright.config.ts', 'tsconfig.json', 'eslint.config.mjs'];
const sha256 = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');
const gitOid = (type: string, bytes: Buffer) =>
  createHash('sha1').update(type + ' ' + bytes.length + '\0').update(bytes).digest();

function gitEntry(path: string, allowLinks = false): { mode: string; oid: Buffer } {
  const stat = lstatSync(path);
  if (stat.isFile()) return { mode: stat.mode & 0o111 ? '100755' : '100644', oid: gitOid('blob', readFileSync(path)) };
  if (allowLinks && stat.isSymbolicLink()) return { mode: '120000', oid: gitOid('blob', readlinkSync(path, 'buffer')) };
  if (!stat.isDirectory()) throw Error('Unsupported file in image input: ' + path);
  const items = readdirSync(path).map(name => {
    const { mode, oid } = gitEntry(join(path, name), allowLinks);
    return { key: Buffer.from(name + (mode === '40000' ? '/' : '')), data: Buffer.concat([Buffer.from(mode + ' ' + name + '\0'), oid]) };
  }).sort((a, b) => Buffer.compare(a.key, b.key));
  return { mode: '40000', oid: gitOid('tree', Buffer.concat(items.map(i => i.data))) };
}

export function verifyGitInputs(root: string, commit: string, commitBase64: string, treeBase64: string): string {
  const commitBytes = Buffer.from(commitBase64, 'base64'), treeBytes = Buffer.from(treeBase64, 'base64');
  const tree = gitOid('tree', treeBytes).toString('hex');
  if (gitOid('commit', commitBytes).toString('hex') !== commit || !commitBytes.toString().startsWith('tree ' + tree + '\n'))
    throw Error('Docker Git commit/tree mismatch');
  const entries = new Map<string, Buffer>();
  for (let index = 0; index < treeBytes.length;) {
    const end = treeBytes.indexOf(0, index);
    if (end < index || end + 21 > treeBytes.length) throw Error('Malformed Git tree');
    entries.set(treeBytes.toString('utf8', index, end), treeBytes.subarray(end + 1, end + 21));
    index = end + 21;
  }
  for (const name of projectRoots) {
    const { mode, oid } = gitEntry(join(root, name));
    if (!entries.get(mode + ' ' + name)?.equals(oid)) throw Error('Docker image differs from Git: ' + name);
  }
  return tree;
}

export const sealPath = '/etc/r7-runner-image.json';
export type ImageManifest = ReturnType<typeof imageManifest>;
export function imageManifest(commit: string, gitCommit: string, gitTree: string) {
  const root = '/app';
  const tree = verifyGitInputs(root, commit, gitCommit, gitTree);
  const pw = ['@playwright/test', 'playwright', 'playwright-core'].map(pkg =>
    JSON.parse(readFileSync(join(root, 'node_modules', pkg, 'package.json'), 'utf8')).version);
  if (Bun.version !== '1.4.4' || pw.some(version => version !== '1.64.1')) throw Error('Unexpected image toolchain versions');
  return { version: 1, commit, tree, gitCommit, gitTree, arch: process.arch, bun: Bun.version, playwright: pw[0] as string,
    bunSha256: sha256(readFileSync('/usr/local/bin/bun')), lockSha256: sha256(readFileSync('/app/bun.lock')),
    dependencyTree: gitEntry('/app/node_modules', true).oid.toString('hex') };
}

if (import.meta.main) {
  const { R7_BUILD_REVISION: revision, R7_GIT_COMMIT: gitCommit, R7_GIT_TREE: gitTree } = process.env;
  if (gitCommit || gitTree) {
    if (!revision || !gitCommit || !gitTree) throw Error('Incomplete Git proof');
    writeFileSync(sealPath, JSON.stringify(imageManifest(revision, gitCommit, gitTree)) + '\n', { mode: 0o444 });
  }
}
