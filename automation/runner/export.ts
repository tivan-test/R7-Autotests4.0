// Офлайн-импорт и чтение MCP используют общую проверку и атомарную запись пары.
import { basename, join, relative, resolve } from 'node:path';
import { readCurrentSnapshot, readSnapshotPair, refreshSnapshot, SNAPSHOT_ROOT, writeSnapshotPair } from './backup';
import { Juxt, juxtToken } from './juxt';
import { redactor } from './export-redaction';
import { writeAtomic } from './run-result';

function exportSecrets(): string[] {
  return [juxtToken(), ...Object.entries(process.env)
    .filter(([key]) => /^R7_(?:USER\d+_(?:PASSWORD|LOGIN)|(?:.*_)?(?:TOKEN|PASSWORD|SECRET|API_KEY))$/i.test(key))
    .map(([, value]) => value ?? '')].filter(Boolean);
}

async function main(args: string[]): Promise<void> {
  const secrets = exportSecrets();
  let directory: string;
  if (!args.length) directory = await refreshSnapshot(SNAPSHOT_ROOT, new Juxt(), undefined, secrets);
  else if (args.length === 2 && args[0] === '--from' && args[1]) {
    directory = await writeSnapshotPair(SNAPSHOT_ROOT, await readSnapshotPair(resolve(args[1]), secrets));
  } else throw Error('Использование: bun run export-safe [--from <каталог>]');
  const active = await readCurrentSnapshot();
  const folder = basename(active.directory);
  const tables = [
    '# Таблицы Juxt', '', `Выгружены ${active.input.exportedAt}. Строки идентифицируются по UUID.`, '',
    '| Таблица | Строк | Колонок Juxt | Данные для скриптов |', '|---|---:|---:|---|',
    ...([['Ввод ручных tests', 'input', active.input], ['Реестр web-pc', 'web-pc', active.webPc]] as const)
      .map(([name, file, table]) => `| [${name}](${folder}/${file}.md) | ${table.rows.length} | ${table.schema.columns.length} | [JSON](${folder}/${file}.json) |`),
    '', 'Столбец UUID добавлен в Markdown для поиска записи. Названия и порядок остальных столбцов взяты из Juxt.', '',
  ];
  writeAtomic(join(SNAPSHOT_ROOT, 'README.md'), tables.join('\n'));
  console.log(`Срез сохранён в ${relative(process.cwd(), directory)}.`);
}

if (import.meta.main) {
  try {
    await main(process.argv.slice(2));
  } catch (error) {
    console.error(redactor(exportSecrets())(error instanceof Error ? error.message : 'Ошибка экспорта.'));
    process.exitCode = 1;
  }
}
