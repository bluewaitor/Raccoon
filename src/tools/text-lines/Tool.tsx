import { useId, useMemo, useState } from 'react';
import { useT } from '../../i18n/context';
import { InputPanel, OutputPanel } from '../../components/ToolLayout';
import { cleanLines, DEFAULT_LINE_OPTIONS, MAX_TEXT_LENGTH, type LineOptions } from './logic';

const strings = {
  zh: {
    input: '原始文本', result: '处理结果', placeholder: '每行一项，粘贴名单、ID 或日志片段…',
    example: '载入示例', trim: '去除首尾空白', skipEmpty: '删除空行', dedupe: '删除重复行',
    ignoreCase: '去重时忽略大小写', order: '排序', none: '保留原顺序', asc: '升序', desc: '降序',
    tooLarge: '原文超过 25 万字符，请分批处理。', failed: '无法访问剪贴板，请手动选中结果复制。',
    count: '输入 {input} 行，输出 {output} 行（去空 {empty}，去重 {duplicate}）',
    note: '按行处理，默认保留重复项中的第一条。排序按自然顺序，例如 item2 在 item10 前面。文本只在当前浏览器处理。',
  },
  en: {
    input: 'Source text', result: 'Cleaned text', placeholder: 'Paste names, IDs, or logs, one item per line…',
    example: 'Load example', trim: 'Trim line ends', skipEmpty: 'Remove blank lines', dedupe: 'Remove duplicates',
    ignoreCase: 'Ignore case when deduplicating', order: 'Sort order', none: 'Original order', asc: 'Ascending', desc: 'Descending',
    tooLarge: 'The source exceeds 250,000 characters. Split it into smaller batches.', failed: 'Clipboard unavailable. Select and copy the output manually.',
    count: '{input} input lines, {output} output lines ({empty} blank and {duplicate} duplicate lines removed)',
    note: 'Processes text line by line and keeps the first duplicate by default. Sorting is natural, so item2 comes before item10. The text stays in this browser.',
  },
} as const;

const action = 'rounded-md border border-surface-3 bg-surface-2 px-3 py-2 text-xs text-text-primary hover:bg-surface-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-50';
const field = 'block min-h-[230px] w-full resize-y bg-transparent p-4 font-mono text-[13px] leading-relaxed text-text-primary placeholder:text-text-dim focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent';
const example = ' item10\nitem2\n\nitem2\n item1 \nITEM1';

export default function TextLinesTool() {
  const { locale, t } = useT();
  const s = strings[locale];
  const id = useId();
  const [source, setSource] = useState('');
  const [options, setOptions] = useState(DEFAULT_LINE_OPTIONS);
  const [copyState, setCopyState] = useState<'ok' | 'failed' | null>(null);
  const oversized = source.length > MAX_TEXT_LENGTH;
  const result = useMemo(() => oversized ? null : cleanLines(source, options, locale === 'zh' ? 'zh-CN' : 'en'), [source, options, locale, oversized]);

  function edit(value: string) {
    setSource(value);
    setCopyState(null);
  }
  function change<K extends keyof LineOptions>(key: K, value: LineOptions[K]) {
    setOptions(current => ({ ...current, [key]: value }));
    setCopyState(null);
  }
  async function copy() {
    try {
      if (!result?.text) return;
      await navigator.clipboard.writeText(result.text);
      setCopyState('ok');
    } catch {
      setCopyState('failed');
    }
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-text-muted">{s.note}</p>
      <div className="flex flex-wrap gap-2 rounded-xl border border-surface-2 bg-surface-1 p-3">
        {(['trim', 'skipEmpty', 'dedupe', 'ignoreCase'] as const).map(key => (
          <label key={key} className="flex min-h-10 cursor-pointer items-center gap-2 rounded-md border border-surface-3 px-3 text-sm text-text-primary">
            <input className="h-4 w-4 accent-[var(--accent)]" type="checkbox" checked={options[key]} onChange={event => change(key, event.currentTarget.checked)} disabled={key === 'ignoreCase' && !options.dedupe} />
            {s[key]}
          </label>
        ))}
        <label className="flex min-h-10 items-center gap-2 px-1 text-sm text-text-primary">
          {s.order}
          <select className="rounded-md border border-surface-3 bg-surface-0 p-2 text-text-primary" value={options.sort} onChange={event => change('sort', event.currentTarget.value as LineOptions['sort'])}>
            <option value="none">{s.none}</option><option value="asc">{s.asc}</option><option value="desc">{s.desc}</option>
          </select>
        </label>
      </div>
      <div className="grid min-w-0 gap-4 sm:grid-cols-2">
        <InputPanel label={s.input} action={<div className="flex flex-wrap gap-2"><button type="button" className={action} onClick={() => edit(example)}>{s.example}</button><button type="button" className={action} onClick={() => edit('')}>{t('common.clear')}</button></div>}>
          <label className="sr-only" htmlFor={`${id}-source`}>{s.input}</label>
          <textarea id={`${id}-source`} className={field} placeholder={s.placeholder} value={source} onChange={event => edit(event.currentTarget.value)} spellCheck={false} aria-invalid={oversized} aria-describedby={oversized ? `${id}-error` : undefined} />
        </InputPanel>
        <OutputPanel label={s.result} action={<button type="button" className={action} onClick={() => void copy()} disabled={!result?.text}>{copyState === 'ok' ? t('common.copied') : t('common.copy')}</button>}>
          <label className="sr-only" htmlFor={`${id}-result`}>{s.result}</label>
          <textarea id={`${id}-result`} className={field} value={result?.text ?? ''} readOnly spellCheck={false} />
        </OutputPanel>
      </div>
      {oversized && <p className="rounded-md bg-error-bg p-3 text-sm text-error" id={`${id}-error`} role="alert">{s.tooLarge}</p>}
      {copyState === 'failed' && <p className="text-sm text-error" role="alert">{s.failed}</p>}
      {result && <p role="status" className="text-sm text-text-muted">{s.count.replace('{input}', String(result.inputLines)).replace('{output}', String(result.outputLines)).replace('{empty}', String(result.skippedEmpty)).replace('{duplicate}', String(result.skippedDuplicate))}</p>}
    </div>
  );
}
