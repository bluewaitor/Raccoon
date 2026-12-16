export type LineOptions = {
  trim: boolean;
  skipEmpty: boolean;
  dedupe: boolean;
  ignoreCase: boolean;
  sort: 'none' | 'asc' | 'desc';
};

export const DEFAULT_LINE_OPTIONS: LineOptions = { trim: true, skipEmpty: true, dedupe: true, ignoreCase: false, sort: 'none' };
export const MAX_TEXT_LENGTH = 250_000;

export function cleanLines(source: string, options: LineOptions, locale: string) {
  const lines = source === '' ? [] : source.split(/\r\n|\r|\n/);
  const seen = new Set<string>();
  const output: string[] = [];
  let skippedEmpty = 0;
  let skippedDuplicate = 0;
  for (const original of lines) {
    const line = options.trim ? original.trim() : original;
    if (options.skipEmpty && line.trim() === '') {
      skippedEmpty++;
      continue;
    }
    if (options.dedupe) {
      const key = options.ignoreCase ? line.toLocaleLowerCase(locale) : line;
      if (seen.has(key)) {
        skippedDuplicate++;
        continue;
      }
      seen.add(key);
    }
    output.push(line);
  }

  if (options.sort !== 'none') {
    const compare = new Intl.Collator(locale, { numeric: true }).compare;
    const sign = options.sort === 'desc' ? -1 : 1;
    output.sort((left, right) => sign * compare(left, right));
  }

  return { text: output.join('\n'), inputLines: lines.length, outputLines: output.length, skippedEmpty, skippedDuplicate };
}
