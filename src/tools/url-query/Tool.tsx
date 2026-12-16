import { useEffect, useId, useRef, useState } from 'react';
import { useT } from '../../i18n/context';
import { formatQuery, parseQuery, MAX_QUERY_ROWS, MAX_SOURCE_LENGTH, queryLimit, type QueryParam } from './logic';

const example = 'https://example.com/search?q=hello+world&tag=frontend&tag=tools&debug#results';

const labels = {
  zh: {
    source: '原始 URL',
    placeholder: '粘贴完整 URL、相对路径，或 ?key=value…',
    example: '载入示例',
    hint: '也支持 key=value 形式的纯查询串。修改原始 URL 会重新解析下方参数。',
    parameters: '查询参数',
    add: '添加参数',
    empty: '当前没有查询参数。可以粘贴带参数的地址，或直接添加。',
    name: '参数名',
    value: '参数值',
    remove: '删除',
    removeRow: '删除参数',
    output: '生成的 URL',
    outputPlaceholder: '生成的地址会显示在这里',
    copyFailed: '无法访问剪贴板，可以手动选中并复制生成的地址。',
    malformed: '原始查询串中的编码不完整或无效。未修改的内容会原样保留。',
    lengthLimit: `原始地址最多支持 ${MAX_SOURCE_LENGTH} 字符。请缩短输入后再生成。`,
    rowLimit: `最多支持 ${MAX_QUERY_ROWS} 个参数。请减少参数后再生成。`,
    note: '重复参数、空名称和空值均可保留。编辑的是解码后的文本；不会访问输入的网址。',
  },
  en: {
    source: 'Source URL',
    placeholder: 'Paste a full URL, relative path, or ?key=value…',
    example: 'Load example',
    hint: 'A bare key=value query also works. Changing the source URL reparses the rows below.',
    parameters: 'Query parameters',
    add: 'Add parameter',
    empty: 'No query parameters yet. Paste a URL with parameters or add one below.',
    name: 'Name',
    value: 'Value',
    remove: 'Remove',
    removeRow: 'Remove parameter',
    output: 'Generated URL',
    outputPlaceholder: 'Your generated URL appears here',
    copyFailed: 'Clipboard unavailable. Select and copy the generated URL manually.',
    malformed: 'The source query contains invalid encoding. Unchanged text is preserved as supplied.',
    lengthLimit: `The source limit is ${MAX_SOURCE_LENGTH} characters. Shorten it before generating a URL.`,
    rowLimit: `Up to ${MAX_QUERY_ROWS} parameters are supported. Shorten the query before generating a URL.`,
    note: 'Duplicate parameters, empty names, and empty values are preserved. Edit decoded text; the tool never opens the URL.',
  },
} as const;

const secondary = 'rounded-md border border-surface-3 bg-surface-1 px-3 py-2 text-xs font-medium text-text-primary hover:bg-surface-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent';
const input = 'w-full min-w-0 rounded-md border border-surface-3 bg-surface-0 px-3 py-2 font-mono text-sm text-text-primary outline-none placeholder:text-text-dim focus:border-accent focus-visible:ring-1 focus-visible:ring-accent';

type Row = QueryParam & { id: number };

export default function Tool() {
  const { locale, t } = useT();
  const copy = labels[locale];
  const sourceId = useId();
  const outputId = useId();
  const parametersId = useId();
  const id = useRef(0);
  const focusTarget = useRef<number | 'add' | null>(null);
  const names = useRef(new Map<number, HTMLInputElement>());
  const addButton = useRef<HTMLButtonElement>(null);
  const [sourceText, setSourceText] = useState('');
  const [source, setSource] = useState(() => parseQuery(''));
  const [rows, setRows] = useState<Row[]>([]);
  const [copyStatus, setCopyStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const limit = queryLimit(sourceText);
  const output = limit ? '' : formatQuery(source, rows);

  useEffect(() => {
    const target = focusTarget.current;
    if (target === null) return;
    if (target === 'add') addButton.current?.focus();
    else names.current.get(target)?.focus();
    focusTarget.current = null;
  }, [rows]);

  useEffect(() => {
    if (copyStatus !== 'success') return;
    const timeout = window.setTimeout(() => setCopyStatus('idle'), 1600);
    return () => window.clearTimeout(timeout);
  }, [copyStatus]);

  function load(value: string) {
    setSourceText(value);
    const parsed = parseQuery(queryLimit(value) ? '' : value);
    setSource(parsed);
    setRows(parsed.params.map((entry) => ({ ...entry, id: id.current++ })));
    setCopyStatus('idle');
  }

  function changeRow(rowId: number, property: 'name' | 'value', value: string) {
    setRows(rows.map((row) => row.id === rowId ? { ...row, [property]: value } : row));
    setCopyStatus('idle');
  }

  function addRow() {
    if (limit || rows.length >= MAX_QUERY_ROWS) return;
    const row = { id: id.current++, name: '', value: '' };
    focusTarget.current = row.id;
    setRows([...rows, row]);
    setCopyStatus('idle');
  }

  function removeRow(index: number) {
    focusTarget.current = rows[index + 1]?.id ?? rows[index - 1]?.id ?? 'add';
    setRows(rows.filter((_, rowIndex) => rowIndex !== index));
    setCopyStatus('idle');
  }

  async function copyOutput() {
    try {
      await navigator.clipboard.writeText(output);
      setCopyStatus('success');
    } catch {
      setCopyStatus('error');
    }
  }

  return (
    <div className="space-y-4">
      <section className="rounded-xl border border-surface-2 bg-surface-1 p-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <label htmlFor={sourceId} className="text-sm font-medium text-text-primary">{copy.source}</label>
          <button type="button" className={secondary} onClick={() => load(example)}>{copy.example}</button>
        </div>
        <textarea
          id={sourceId}
          className={input}
          rows={2}
          value={sourceText}
          spellCheck={false}
          autoComplete="off"
          autoCapitalize="off"
          onChange={(event) => load(event.target.value)}
          placeholder={copy.placeholder}
        />
        <p className="mt-2 text-xs leading-relaxed text-text-muted">{copy.hint}</p>
        {limit && <p className="mt-2 text-xs text-error" role="alert">{limit === 'length' ? copy.lengthLimit : copy.rowLimit}</p>}
        {source.hasMalformedEncoding && <p className="mt-2 text-xs text-error" role="status">{copy.malformed}</p>}
      </section>

      <section aria-labelledby={parametersId} className="rounded-xl border border-surface-2 bg-surface-1 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id={parametersId} className="text-sm font-medium text-text-primary">{copy.parameters}</h2>
          <button type="button" ref={addButton} className={secondary + ' disabled:cursor-not-allowed disabled:opacity-50'} disabled={Boolean(limit) || rows.length >= MAX_QUERY_ROWS} onClick={addRow}>{copy.add}</button>
        </div>
        {rows.length === 0
          ? !limit && <p className="mt-3 text-sm text-text-muted">{copy.empty}</p>
          : (
            <ol className="mt-3 space-y-2">
              {rows.map((row, index) => (
                <li key={row.id} className="grid min-w-0 grid-cols-2 gap-2 rounded-lg border border-surface-2 p-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:rounded-none sm:border-0 sm:p-0">
                  <input
                    aria-label={`${copy.name} ${index + 1}`}
                    className={input}
                    value={row.name}
                    onChange={(event) => changeRow(row.id, 'name', event.target.value)}
                    ref={(node) => {
                      if (node) names.current.set(row.id, node);
                      else names.current.delete(row.id);
                    }}
                    placeholder={copy.name}
                    autoCapitalize="off"
                    autoComplete="off"
                    spellCheck={false}
                  />
                  <input
                    aria-label={`${copy.value} ${index + 1}`}
                    className={input}
                    value={row.value}
                    onChange={(event) => changeRow(row.id, 'value', event.target.value)}
                    placeholder={copy.value}
                    autoCapitalize="off"
                    autoComplete="off"
                    spellCheck={false}
                  />
                  <button
                    type="button"
                    aria-label={`${copy.removeRow} ${index + 1}`}
                    className={secondary + ' col-span-2 justify-self-end sm:col-span-1'}
                    onClick={() => removeRow(index)}
                  >
                    {copy.remove}
                  </button>
                </li>
              ))}
            </ol>
          )}
      </section>

      <section className="rounded-xl border border-surface-2 bg-surface-1 p-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <label htmlFor={outputId} className="text-sm font-medium text-text-primary">{copy.output}</label>
          <button
            type="button"
            onClick={copyOutput}
            disabled={!output}
            className="rounded-md bg-accent px-3 py-2 text-xs font-medium text-white hover:bg-accent-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-40"
          >
            {copyStatus === 'success' ? t('common.copied') : t('common.copy')}
          </button>
        </div>
        <textarea
          id={outputId}
          className={input}
          rows={2}
          readOnly
          spellCheck={false}
          value={output}
          placeholder={copy.outputPlaceholder}
        />
        <p className="mt-2 text-xs leading-relaxed text-text-muted">{copy.note}</p>
        <div className={copyStatus === 'error' ? 'mt-2 text-xs text-error' : 'sr-only'} role="status">
          {copyStatus === 'error' ? copy.copyFailed : copyStatus === 'success' ? t('common.copied') : ''}
        </div>
      </section>
    </div>
  );
}
