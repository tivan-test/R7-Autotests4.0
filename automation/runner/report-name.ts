const clock = new Intl.DateTimeFormat('ru-RU', {
  timeZone: 'Europe/Moscow', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

function localParts(date: Date) {
  const parts = Object.fromEntries(clock.formatToParts(date).map(part => [part.type, part.value]));
  return { date: `${parts.day}.${parts.month}.${parts.year}`, time: `${parts.hour}:${parts.minute}` };
}

/** Display title only. Operation IDs and portable archive paths remain separate. */
export function runReportName(startedAt: string, finishedAt: string): string {
  const start = new Date(startedAt), finish = new Date(finishedAt);
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(finish.getTime()) || finish < start)
    throw Error('Для названия отчёта нужны фактические начало и окончание в правильном порядке.');
  const from = localParts(start), to = localParts(finish);
  return `${from.date} ${from.time}-${from.date === to.date ? '' : to.date + ' '}${to.time}`;
}

export function walkReportName(startedAt: string, finishedAt: string): string {
  return 'Обход ' + runReportName(startedAt, finishedAt);
}
