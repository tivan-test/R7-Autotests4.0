import { randomUUID } from 'node:crypto';
import { link, mkdir, readFile, readdir, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { campaignTests, sourceUuidFromSpec, validateCatalog } from '../catalog/entries';
import manifest from '../catalog/web-pc.json';
import { isRowId } from '../runner/juxt';
import type { ProductKind } from '../runner/selection';

type Reservation = { id: string; sourceUuid: string };
const isTestId = (id: unknown): id is string => typeof id === 'string' && /^(SM|RG)-\d{4}$/.test(id);

export async function reserveTestId(directory: string, sourceUuid: string, kind: ProductKind,
  occupiedIds: readonly string[] = []): Promise<string> {
  if (!isRowId(sourceUuid) || !['smoke', 'regress'].includes(kind) || occupiedIds.some(id => !isTestId(id))) {
    throw Error('Для резерва нужны UUID источника, вид и достоверный набор занятых ID.');
  }
  validateCatalog();
  sourceUuid = sourceUuid.toLowerCase();
  const prefix = kind === 'smoke' ? 'SM-' : 'RG-';
  const folder = join(directory, 'reservations');
  await mkdir(folder, { recursive: true, mode: 0o700 });
  const historical = await Promise.all(manifest.tests.filter(test => test.role !== 'setup').map(async ({ id, file }) => {
    const source = await readFile(new URL('../../' + file, import.meta.url), 'utf8');
    return { id, sourceUuid: sourceUuidFromSpec(source, file) };
  }));
  const catalog = [...historical, ...campaignTests];

  // One immutable slot per allocation. A concurrent winner is reread before selecting another ID.
  for (;;) {
    const files = (await readdir(folder)).filter(name => name.endsWith('.json')).sort();
    const reservations = await Promise.all(files.map(async (name, index): Promise<Reservation> => {
      if (name !== slot(index)) throw Error('Нарушен порядок сохранённых резервов.');
      return JSON.parse(await readFile(join(folder, name), 'utf8'));
    }));
    const byId = new Map<string, string>();
    const bySource = new Map<string, string>();
    for (const entry of [...catalog, ...reservations]) {
      if (!isTestId(entry?.id) || !isRowId(entry.sourceUuid) || entry.sourceUuid !== entry.sourceUuid.toLowerCase() ||
          (byId.has(entry.id) && byId.get(entry.id) !== entry.sourceUuid) ||
          (bySource.has(entry.sourceUuid) && bySource.get(entry.sourceUuid) !== entry.id)) {
        throw Error('Конфликт ID и UUID владельца между каталогом и резервами.');
      }
      byId.set(entry.id, entry.sourceUuid);
      bySource.set(entry.sourceUuid, entry.id);
    }
    if (reservations.some(({ id }) => manifest.issuedIds.includes(id))) throw Error('Резерв использует ранее выданный ID.');
    const known = bySource.get(sourceUuid);
    if (known) {
      if (!known.startsWith(prefix)) throw Error(`Источник ${sourceUuid} уже владеет ID другого вида: ${known}.`);
      return known;
    }
    const occupied = [...manifest.issuedIds, ...byId.keys(), ...occupiedIds];
    const highest = Math.max(0, ...occupied.filter(id => id.startsWith(prefix)).map(id => Number(id.slice(3))));
    if (highest >= 9999) throw Error(`Свободные четырёхзначные ID ${prefix} закончились.`);
    const id = prefix + String(highest + 1).padStart(4, '0');
    const temp = join(folder, randomUUID() + '.tmp');
    await writeFile(temp, JSON.stringify({ id, sourceUuid }) + '\n', { flag: 'wx', mode: 0o600 });
    try {
      await link(temp, join(folder, slot(files.length)));
      return id;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
    } finally {
      await unlink(temp);
    }
  }
}

function slot(index: number) { return String(index + 1).padStart(5, '0') + '.json'; }
