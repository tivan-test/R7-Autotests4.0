import { readCurrentSnapshot } from '../runner/backup';
import { verifyWebPcSnapshot } from '../runner/web-pc-snapshot';

if (import.meta.main) {
  try {
    const snapshot = await readCurrentSnapshot();
    const { counts, statuses } = await verifyWebPcSnapshot(snapshot);
    const manualIds = counts.emptyManualIds === null ? 'столбец ручного ID отсутствует' : `пустых ручных ID ${counts.emptyManualIds}`;
    console.log(`Ввод 3288 · ${snapshot.input.exportedAt} · ${counts.input} строк · ${manualIds}`);
    console.log(`Предусловия с текстом: ${counts.preText}, «нет»: ${counts.preNone}. Постусловия: ${counts.post}.`);
    console.log(`«Готово»: ${counts.ready}. Связи исходных сценариев: ${counts.originalSources}. Пустые выбор, связь и обратная связь: ${counts.untouched}.`);
    console.log(`web-pc 3282 · ${snapshot.webPc.exportedAt} · ${counts.registry} записей · ${Object.entries(statuses)
      .filter(([, status]) => status !== 'Работает').map(([id, status]) => id + ' — ' + (status ?? 'нет попыток')).join(', ') || 'все работают'}.`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Ошибка проверки среза.');
    process.exitCode = 1;
  }
}
