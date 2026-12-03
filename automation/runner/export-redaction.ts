// Очистка текста из прежнего safe-export и фильтр локальных PNG.
const markdownLink = /!?\[[^\]\r\n]*\]\([ \t]*(?:<([^>\r\n]+)>|((?:\\[()]|\([^()\r\n]*\)|[^()\r\n])+?))(?:[ \t]+(?:"[^"\r\n]*"|'[^'\r\n]*'|\([^()\r\n]*\)))?[ \t]*\)/g;
const codeSpan = /`([^`\r\n]+)`/g;
const pngToken = /[^\s`<>()"'[\],;]+?\.png(?:[?#][^\s`<>()"'[\],;]*)?(?=$|[\s`<>()"'[\].,:;!?])/gi;

function isLocalPng(target: string): boolean {
  const path = target.trim().split(/[?#]/, 1)[0];
  if (!/\.png$/i.test(path)) return false;
  return /^(?:[a-z]:[/\\]|file:)/i.test(path) || !/^(?:[a-z][\w+.-]*:|\/\/)/i.test(path);
}

const withoutLocalPng = (text: string) => text
  .replace(markdownLink, (reference, angleTarget, target) => isLocalPng(angleTarget ?? target) ? '' : reference)
  .replace(codeSpan, (reference, target) => isLocalPng(target) ? '' : reference)
  .replace(pngToken, target => isLocalPng(target) ? '' : target)
  .replace(/Скриншот:\s*(?=$|[.,)]|\r?\n)/gi, '');

const marker = '[REDACTED]';
const sensitiveKey = [
  'authorization', 'proxy[-_ ]?authorization', 'set[-_ ]?cookie', 'cookies?',
  'password', 'passwd', 'pwd', 'credentials?', 'secrets?', 'passphrase',
  '[a-z\\d_]*(?:password|passwd|_login)', '[a-z\\d_-]*(?:token|api[-_]?key|client[-_]?secret)',
  '(?:access|refresh|session|id)[-_ ]?token', '(?:private[-_ ]?)?session(?:[-_ ]?id)?',
  'storage[-_ ]?state', '(?:local|session)[-_ ]?storage',
  'парол(?:ь|я|и|ей|ем)(?:[ \\t]+(?:пользователя|уч[её]тной записи))?', 'куки', 'токен', 'ключ доступа',
].join('|');
const label = String.raw`(?<![\p{L}\p{N}_])(?:${sensitiveKey})["'\x60]?[^\S\n]*[:=]`;
const assignment = new RegExp(String.raw`${label}[^\n]*(?:\n[ \t]+[^\n]*)*`, 'giu');
const blockValue = new RegExp(String.raw`${label}\s*[\[{"'\x60]`, 'giu');
const sensitiveCall = /\b(?:(?:cookies?|setCookie|addCookies|cookies\s*\.\s*set)\s*\(|(?:localStorage|sessionStorage)\s*(?:\.\s*setItem|\[\s*["'`]setItem["'`]\s*\])\s*\(|headers\s*\.\s*(?:set|append)\s*\((?=\s*["'`](?:set-)?cookie["'`]))/gi;
const privateKey = /-----BEGIN ((?:[A-Z\d]+ )*PRIVATE KEY(?: BLOCK)?)-----[\s\S]*?(?:-----END \1-----|$)/gi;
const cookieFlag = String.raw`(?:(?<!\w)--cookie(?:-jar)?|\bcurl\b[^\n]*?[ \t]-b)`;
const shellSpace = String.raw`(?:[ \t]|\\\n)`;
const quotedCookieArgument = new RegExp(String.raw`${cookieFlag}(?:${shellSpace}*=${shellSpace}*|${shellSpace}+)\$?["'\x60]`, 'gi');
const cookieArgument = new RegExp(String.raw`${cookieFlag}(?=[=\s])[^\n]*(?:\n[ \t]+[^\n]*)*`, 'gi');
const privatePath = /(?:[a-z]:)?[^\s"'\x60<>()\[\],;]*\bprivate[/\\]+(?:auth|runs|backups|\.env)[^\s"'\x60<>()\[\],;]*/gi;

const closingDelimiter: Record<string, string> = { '(': ')', '[': ']', '{': '}' };
const isQuote = (ch: string) => ch === '"' || ch === "'" || ch === '`';

function endOfBlock(text: string, opening: number): number {
  const first = text[opening];
  let quote = isQuote(first) ? first : '';
  const closing = quote ? [] : [closingDelimiter[first]];
  for (let i = opening + 1; i < text.length; i++) {
    const ch = text[i];
    if (quote) {
      if (ch === '\\') i++;
      else if (ch === quote) {
        quote = '';
        if (!closing.length) return i + 1;
      }
    } else if (isQuote(ch)) quote = ch;
    else if (Object.hasOwn(closingDelimiter, ch)) closing.push(closingDelimiter[ch]);
    else if (ch === closing.at(-1)) {
      closing.pop();
      if (!closing.length) return i + 1;
    }
  }
  // An incomplete credential block has no trustworthy ending.
  return text.length;
}

function redactBlocks(text: string, delimiter: RegExp): string {
  let output = '';
  let copied = 0;
  for (let match = delimiter.exec(text); match; match = delimiter.exec(text)) {
    output += text.slice(copied, match.index) + marker;
    copied = endOfBlock(text, delimiter.lastIndex - 1);
    delimiter.lastIndex = copied;
  }
  return output + text.slice(copied);
}

type DelimitedScope = { start: number; close: string; fields?: Set<string> };

function isCookieRecord({ fields }: DelimitedScope): boolean {
  return !!fields?.has('name') && fields.has('value') && fields.size > 2;
}

function redactCookieRecords(text: string): string {
  const token = /[{}()[\],"'`]/g;
  const field = /\s*(["'`]?)(name|value|domain|url|path|httpOnly|secure|sameSite|expires|partitionKey)\1\s*:/iy;
  const scopes: DelimitedScope[] = [];
  const sensitive: { start: number; end: number }[] = [];
  const readField = (fields: Set<string>) => {
    field.lastIndex = token.lastIndex;
    const key = field.exec(text)?.[2];
    if (key) fields.add(key.toLowerCase());
  };

  // Record keys at their own object depth and skip strings, including escaped delimiters.
  for (let match = token.exec(text); match; match = token.exec(text)) {
    const ch = match[0];
    const scope = scopes.at(-1);
    if (scope && isQuote(ch)) token.lastIndex = endOfBlock(text, match.index);
    else if ((scope || ch === '{') && Object.hasOwn(closingDelimiter, ch)) {
      const fields = ch === '{' ? new Set<string>() : undefined;
      scopes.push({ start: match.index, close: closingDelimiter[ch], fields });
      if (fields) readField(fields);
    } else if (scope && ch === scope.close) {
      scopes.pop();
      if (isCookieRecord(scope)) sensitive.push({ start: scope.start, end: token.lastIndex });
    } else if (scope?.fields && ch === ',') readField(scope.fields);
  }

  for (const { start, fields } of scopes) {
    // An open object may already expose its value while any identifying keys lie beyond the cut.
    if (fields?.has('value')) sensitive.push({ start, end: text.length });
  }
  let output = '';
  let copied = 0;
  for (const { start, end } of sensitive.sort((a, b) => a.start - b.start)) {
    if (start < copied) continue; // A previously masked parent already covers this object.
    output += text.slice(copied, start) + marker;
    copied = end;
  }
  return output + text.slice(copied);
}

export function redactor(secretValues: readonly string[], options: { preserveAttachmentReferences?: boolean } = {}): (text: string) => string {
  const variants = new Set<string>();
  for (const secret of secretValues) {
    if (!secret) continue;
    variants.add(secret);
    variants.add(JSON.stringify(secret).slice(1, -1));
    try { variants.add(encodeURIComponent(secret)); } catch { /* The literal and JSON variants cover malformed Unicode. */ }
  }
  const escaped = [...variants].sort((a, b) => b.length - a.length).map(secret => secret.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const known = escaped.length ? new RegExp(escaped.join('|'), 'g') : undefined;
  return value => {
    const text = value.replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, '');
    const withoutKeys = text.replace(privateKey, marker);
    const withoutCalls = redactBlocks(withoutKeys, sensitiveCall);
    const withoutArguments = redactBlocks(withoutCalls, quotedCookieArgument);
    const sanitizedBlocks = redactBlocks(withoutArguments, blockValue);
    const records = redactCookieRecords(sanitizedBlocks);
    // Typed attachment metadata has already rejected local paths and embedded bytes.
    // Preserve its server PNG URLs/basenames; all credential filters still apply.
    const clean = (options.preserveAttachmentReferences ? records : withoutLocalPng(records))
      .replace(cookieArgument, marker)
      .replace(assignment, marker)
      .replace(/\b(?:Bearer|Basic)\s+[A-Za-z\d+/=_~.-]+/gi, marker)
      .replace(/\b(?:oct_[\w-]+|sk-(?:proj-)?[\w-]{12,}|eyJ[\w-]+\.[\w-]+\.[\w-]+)\b/g, marker)
      .replace(/(https?:\/\/)[^/\s@]+@/gi, '$1' + marker + '@')
      .replace(/\bdata:image\/[^;,\s]+;base64,[a-z\d+/=]+/gi, marker)
      .replace(privatePath, marker);
    return known ? clean.replace(known, marker) : clean;
  };
}
