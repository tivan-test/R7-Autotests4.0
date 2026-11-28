type TimePrecision = 'minutes' | 'seconds';

export function generatedNameFormat(prefix: string, precision: TimePrecision) {
  const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const date = '(0[1-9]|[12]\\d|3[01])\\.(0[1-9]|1[0-2])\\.(\\d{4})';
  const time = '([01]\\d|2[0-3]):[0-5]\\d';
  const seconds = precision === 'seconds' ? ':[0-5]\\d' : '';
  return new RegExp('^' + escaped + '_' + date + '_' + time + seconds + '$');
}

export function isGeneratedName(value: string, prefix: string, precision: TimePrecision) {
  const match = generatedNameFormat(prefix, precision).exec(value);
  if (!match || match[0] !== value) return false;
  const [day, month, year] = match.slice(1, 4).map(Number);
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  return year > 0 && date.getUTCDate() === day && date.getUTCMonth() === month - 1;
}
