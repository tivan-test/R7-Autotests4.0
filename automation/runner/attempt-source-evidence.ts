import type { DockerAttemptSource } from './docker-execution';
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
type UnknownAttemptSource = {
  status: 'unknown';
  expectedSha256?: string;
  reason: 'source-unobserved' | 'source-drift' | 'source-loader-unavailable';
};

export type NativeAttemptSource = {
  status: 'verified';
  basis: 'immutable-native-image';
  expectedSha256: string;
  imageSourceSha256: string;
  launchRef: string;
};
export type AttemptSourceFact = UnknownAttemptSource | NativeAttemptSource | DockerAttemptSource;
export type StoredSourceFact = AttemptSourceFact | { status: 'verified'; expectedSha256: string; observedSha256: string };

export function verifiedSourceSha256(source: StoredSourceFact | undefined): string | undefined {
  if (source?.status !== 'verified') return;
  const sha = 'basis' in source ? source.imageSourceSha256 : source.observedSha256;
  return isDigest(sha) && sha === source.expectedSha256 ? sha : undefined;
}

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

export function attemptSourceFact(envelope: PhaseEnvelope, pair: PhasePair, boundary?: PhaseSourceBoundary,
  image?: Pick<NativeAttemptSource, 'imageSourceSha256' | 'launchRef'> | Pick<DockerAttemptSource, 'imageSourceSha256' | 'manifestSha256'>): AttemptSourceFact {
  const scope = boundary?.scope;
  if (!scope || scope.operationId !== envelope.operationId || scope.phase !== envelope.phase ||
      scope.id !== pair.id || scope.file !== pair.file || scope.project !== pair.project) {
    return { status: 'unknown', reason: 'source-unobserved' };
  }
  const { expectedSha256 } = scope;
  const drifted = [boundary.beforeSha256, boundary.afterSha256, image?.imageSourceSha256]
    .some(sha => sha !== undefined && sha !== expectedSha256);
  if (drifted) return { status: 'unknown', expectedSha256, reason: 'source-drift' };
  if (image && boundary.beforeSha256 === expectedSha256 && boundary.afterSha256 === expectedSha256) {
    return 'manifestSha256' in image
      ? { status: 'verified', basis: 'immutable-docker-image', expectedSha256, ...image }
      : { status: 'verified', basis: 'immutable-native-image', expectedSha256, ...image };
  }
  // Disk snapshots alone cannot establish what a worker executed.
  return { status: 'unknown', expectedSha256, reason: 'source-loader-unavailable' };
}
