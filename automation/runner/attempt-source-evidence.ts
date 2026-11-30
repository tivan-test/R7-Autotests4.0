import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import type { PhaseEnvelope, PhasePair } from './phase-attempt-evidence';
import { browserProjectIds, setupProjectName } from './selection';

const productRoot = 'tests/web-pc';

type PhaseSourceScope = PhaseEnvelope & PhasePair & { expectedSha256: string };
type SourceCatalogEntry = { id: string; file: string; sourceSha256: string };
export type PhaseSourceBoundary = {
  scope: PhaseSourceScope;
  beforeSha256?: string;
  afterSha256?: string;
};
export type AttemptSourceFact = {
  status: 'unknown';
  expectedSha256?: string;
  reason: 'source-unobserved' | 'source-drift' | 'source-loader-unavailable';
};

const isDigest = (value: unknown): value is string => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const digest = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');

function validPair(pair: PhasePair, phase: string): boolean {
  if (!/^(SM|RG)-\d{4}$/.test(pair.id)) return false;
  if (pair.id === 'SM-0000') {
    return phase === pair.project && browserProjectIds.some(id => setupProjectName(id) === pair.project) &&
      /^setup\/SM-0000-[^/\\?#\x00-\x1f]+\.setup\.ts$/.test(pair.file);
  }
  const match = /^(smoke|regress)\/((?:SM|RG)-\d{4})-[^/\\?#\x00-\x1f]+\.spec\.ts$/.exec(pair.file);
  return /^products-\d{4,}$/.test(phase) && browserProjectIds.some(id => id === pair.project) &&
    match?.[2] === pair.id && match[1] === (pair.id.startsWith('SM-') ? 'smoke' : 'regress');
}

function canonicalFile(root: string, file: string): string | undefined {
  try {
    const path = join(realpathSync(root), productRoot, file);
    return realpathSync(path) === path && lstatSync(path).isFile() ? path : undefined;
  } catch { return undefined; }
}

export function capturePhaseSource(
  root: string, envelope: PhaseEnvelope, pairs: readonly PhasePair[], catalog: readonly SourceCatalogEntry[],
): PhaseSourceBoundary | undefined {
  if (pairs.length !== 1 || !validPair(pairs[0], envelope.phase)) return;
  const { id, file, project } = pairs[0];
  const entries = catalog.filter(entry => entry.id === id);
  if (entries.length !== 1 || entries[0].file !== productRoot + '/' + file || !isDigest(entries[0].sourceSha256)) return;
  const scope = { ...envelope, id, file, project, expectedSha256: entries[0].sourceSha256 };
  return { scope, beforeSha256: phaseSourceDiskSha256(root, scope) };
}

export function phaseSourceDiskSha256(root: string, scope: PhaseSourceScope): string | undefined {
  try {
    const file = canonicalFile(root, scope.file);
    return file && digest(readFileSync(file));
  } catch { return undefined; }
}

export function attemptSourceFact(envelope: PhaseEnvelope, pair: PhasePair, boundary?: PhaseSourceBoundary): AttemptSourceFact {
  const scope = boundary?.scope;
  if (!scope || scope.operationId !== envelope.operationId || scope.phase !== envelope.phase ||
      scope.id !== pair.id || scope.file !== pair.file || scope.project !== pair.project) {
    return { status: 'unknown', reason: 'source-unobserved' };
  }
  // The pinned Bun runtime cannot delegate a matched onLoad back to its stock loader.
  // Catalog and disk boundaries cannot establish what a worker actually executed.
  const { expectedSha256 } = scope;
  const drifted = [boundary.beforeSha256, boundary.afterSha256].some(sha => sha !== undefined && sha !== expectedSha256);
  return { status: 'unknown', expectedSha256, reason: drifted ? 'source-drift' : 'source-loader-unavailable' };
}
