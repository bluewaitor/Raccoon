import { useEffect, useId, useMemo, useState } from 'react';
import { useT } from '../../i18n/context';
import { findDatasets, findFields, makeTsv, readField, MAX_INPUT, MAX_ROWS, MAX_SELECTED, PREVIEW_ROWS } from './logic';

const sample = JSON.stringify({
  data: {
    users: [
      { id: 101, profile: { name: '林晓', city: '厦门' }, active: true, score: 98.5 },
      { id: 102, profile: { name: 'Chen Wei', city: '上海' }, active: false, score: 75 },
      { id: 103, profile: { name: '周宁' }, active: true, score: null, note: 'New member' },
    ],
  },
}, null, 2);

const labels = {
  zh: {
    input: '原始 JSON', example: '载入示例', clear: '清空', placeholder: '粘贴包含记录数组的 JSON 响应…',
    invalid: '无效的 JSON。请检查逗号、引号与括号是否完整。',
    tooLong: '输入超过 100 万字符，请缩小范围后再提取。原文未截断。',
    noArrays: '没有找到记录数组。可粘贴对象数组，或包含对象数组的 JSON。',
    arrays: '记录数组', limitedArrays: '只列出已扫描到的数组。数据过大或嵌套过深时，建议单独粘贴目标数组。',
    fields: '选择字段', filter: '筛选字段', filterHint: '输入字段名筛选…',
    fieldsHint: '点击字段路径添加列；导出列顺序与选择顺序一致。',
    noFields: '这个数组中没有可提取的标量字段。', noMatches: '没有匹配的字段。',
    limitedFields: '仅列出已扫描到的字段。数据过大或嵌套过深时，请缩小范围。',
    unsafeNumber: '含超过浏览器精确范围的数值，可能已被四舍五入。要保留长 ID 的原始数字，请在源 JSON 中给 ID 加双引号。',
    selectLimit: `最多可选择 ${MAX_SELECTED} 列，请先取消一些字段。`,
    reset: '清除选择', selected: '已选列数', preview: '表格预览', copy: '复制 TSV', copied: '已复制 TSV',
    chooseFirst: '选择字段后，这里会出现结果。', row: '行',
    rowSummary: (visible: number, total: number) => `预览前 ${visible} 行，共 ${total} 行。`,
    rowLimit: `导出及字段扫描只包含前 ${MAX_ROWS.toLocaleString('zh-CN')} 行。`,
    missing: '缺失字段', empty: '空字符串', emptyRows: '此数组没有记录。',
    notes: '缺失字段导出为空，JSON 的 null 保留为 null。疑似电子表格公式的文本按纯文本导出。',
    copyFailed: '无法访问剪贴板，可手动复制下方 TSV。',
    tsv: 'TSV 文本',
  },
  en: {
    input: 'Source JSON', example: 'Load example', clear: 'Clear', placeholder: 'Paste a JSON response containing a record array…',
    invalid: 'Invalid JSON. Check the commas, quotes, and brackets.',
    tooLong: 'The input exceeds 1 million characters. Paste a smaller selection; the source has not been truncated.',
    noArrays: 'No record arrays found. Paste an object array or JSON containing one.',
    arrays: 'Record array', limitedArrays: 'Only scanned arrays are shown. For large or deeply nested data, paste the target array separately.',
    fields: 'Select fields', filter: 'Filter fields', filterHint: 'Search field paths…',
    fieldsHint: 'Select field paths to add columns. They export in the order selected.',
    noFields: 'This array has no scalar fields to extract.', noMatches: 'No matching fields.',
    limitedFields: 'Only scanned fields are shown. Narrow the input if it is large or deeply nested.',
    unsafeNumber: 'Some numbers are outside the browser’s exact range and may be rounded. Quote long IDs in the source JSON to preserve their digits.',
    selectLimit: `Select up to ${MAX_SELECTED} columns. Deselect a field to add another.`,
    reset: 'Clear selection', selected: 'Selected columns', preview: 'Table preview', copy: 'Copy TSV', copied: 'TSV copied',
    chooseFirst: 'Select fields to preview the results.', row: 'Row',
    rowSummary: (visible: number, total: number) => `Showing the first ${visible} of ${total} rows.`,
    rowLimit: `Export and field scanning use the first ${MAX_ROWS.toLocaleString('en')} rows only.`,
    missing: 'Missing field', empty: 'Empty string', emptyRows: 'This array has no records.',
    notes: 'Missing fields export as blank; JSON null remains null. Formula-like input strings export as plain text.',
    copyFailed: 'Clipboard unavailable. You can copy the TSV below manually.',
    tsv: 'TSV text',
  },
} as const;

const button = 'rounded-md border border-surface-3 px-3 py-2 text-xs font-medium text-text-primary hover:bg-surface-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50';
const ctrl = 'w-full min-w-0 rounded-md border border-surface-3 bg-surface-0 px-3 py-2 text-sm text-text-primary outline-none placeholder:text-text-dim focus:border-accent focus-visible:ring-1 focus-visible:ring-accent';

export default function Tool() {
  const { locale } = useT();
  const copy = labels[locale];
  const id = useId();
  const [input, setInput] = useState('');
  const [datasetLabel, setDatasetLabel] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [filter, setFilter] = useState('');
  const [copied, setCopied] = useState<'none' | 'ok' | 'error'>('none');

  const analysis = useMemo(() => {
    if (input.length > MAX_INPUT) return { error: 'tooLong' as const };
    if (!input.trim()) return null;
    try { return findDatasets(JSON.parse(input)); }
    catch { return { error: 'invalid' as const }; }
  }, [input]);
  const result = analysis && 'datasets' in analysis ? analysis : null;
  const dataset = result?.datasets.find(({ label }) => label === datasetLabel) ?? result?.datasets[0];
  const { fields, truncated, unsafeNumber } = useMemo(() => findFields(dataset), [dataset]);

  const lookup = useMemo(() => new Map(fields.map((field) => [field.label, field])), [fields]);
  const columns = selected.flatMap((label) => {
    const field = lookup.get(label);
    return field ? [field] : [];
  });
  const visibleFields = fields.filter(({ label }) => label.toLowerCase().includes(filter.trim().toLowerCase()));
  const preview = dataset?.values.slice(0, PREVIEW_ROWS) ?? [];

  useEffect(() => {
    if (copied !== 'ok') return;
    const timer = window.setTimeout(() => setCopied('none'), 1600);
    return () => window.clearTimeout(timer);
  }, [copied]);

  function resetSelection() {
    setSelected([]);
    setFilter('');
    setCopied('none');
  }

  function changeSource(value: string) {
    setInput(value);
    setDatasetLabel('');
    resetSelection();
  }

  function toggleField(label: string) {
    setSelected((current) => current.includes(label)
      ? current.filter((field) => field !== label)
      : current.length < MAX_SELECTED ? [...current, label] : current);
    setCopied('none');
  }

  async function exportTable() {
    if (!dataset || !columns.length) return;
    try {
      await navigator.clipboard.writeText(makeTsv(dataset, columns));
      setCopied('ok');
    } catch {
      setCopied('error');
    }
  }

  return (
    <div className="space-y-4">
      <section className="rounded-xl border border-surface-2 bg-surface-1 p-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <label htmlFor={id + '-input'} className="text-sm font-medium text-text-primary">{copy.input}</label>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={button} onClick={() => changeSource(sample)}>{copy.example}</button>
            <button type="button" className={button} disabled={!input} onClick={() => changeSource('')}>{copy.clear}</button>
          </div>
        </div>
        <textarea id={id + '-input'} rows={6} value={input} placeholder={copy.placeholder} spellCheck={false}
          onChange={(event) => changeSource(event.target.value)} className={ctrl + ' font-mono'} />
        {analysis && 'error' in analysis && <p className="mt-2 text-sm text-error" role="alert">{copy[analysis.error]}</p>}
        {result && result.datasets.length === 0 && <p className="mt-2 text-sm text-text-muted">{copy.noArrays}</p>}
        {result?.truncated && <p className="mt-2 text-xs text-text-muted">{copy.limitedArrays}</p>}
      </section>

      {dataset && (
        <section className="rounded-xl border border-surface-2 bg-surface-1 p-4">
          <label htmlFor={id + '-array'} className="mb-2 block text-sm font-medium text-text-primary">{copy.arrays}</label>
          <select id={id + '-array'} value={dataset.label} className={ctrl + ' font-mono'} onChange={(event) => {
            setDatasetLabel(event.target.value);
            resetSelection();
          }}>
            {result?.datasets.map(({ label, values }) => <option key={label} value={label}>{label + ' (' + values.length + ')'}</option>)}
          </select>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <h2 id={id + '-fields'} className="text-sm font-medium text-text-primary">{copy.fields}</h2>
            <button type="button" className={button} disabled={!selected.length} onClick={() => { setSelected([]); setCopied('none'); }}>{copy.reset}</button>
          </div>
          <p className="mt-2 text-xs text-text-muted">{copy.fieldsHint} <span aria-live="polite">{copy.selected}: {selected.length}</span></p>
          {fields.length > 0 ? (
            <>
              <input type="search" aria-label={copy.filter} value={filter} placeholder={copy.filterHint}
                onChange={(event) => setFilter(event.target.value)} className={ctrl + ' mt-2'} />
              <div role="group" aria-labelledby={id + '-fields'} className="mt-2 grid max-h-72 gap-2 overflow-y-auto sm:grid-cols-2">
                {visibleFields.map(({ label }) => {
                  const checked = selected.includes(label);
                  return (
                    <label key={label} className="flex min-w-0 cursor-pointer items-center gap-2 rounded-md border border-surface-3 px-2 py-2 text-sm text-text-primary has-[:checked]:border-accent has-[:checked]:bg-accent-muted has-[:disabled]:opacity-50">
                      <input type="checkbox" checked={checked} disabled={!checked && selected.length >= MAX_SELECTED}
                        onChange={() => toggleField(label)} className="h-4 w-4 shrink-0 accent-accent" />
                      <span className="break-all font-mono">{label}</span>
                    </label>
                  );
                })}
              </div>
              {!visibleFields.length && <p className="mt-2 text-sm text-text-muted">{copy.noMatches}</p>}
            </>
          ) : <p className="mt-2 text-sm text-text-muted">{copy.noFields}</p>}
          {selected.length >= MAX_SELECTED && <p className="mt-2 text-xs text-text-muted" role="status">{copy.selectLimit}</p>}
          {unsafeNumber && <p className="mt-2 text-xs text-error" role="status">{copy.unsafeNumber}</p>}
          {truncated && <p className="mt-2 text-xs text-text-muted">{copy.limitedFields}</p>}
          {dataset.values.length > MAX_ROWS && <p className="mt-2 text-xs text-text-muted">{copy.rowLimit}</p>}
        </section>
      )}

      {dataset && (
        <section className="min-w-0 rounded-xl border border-surface-2 bg-surface-1 p-4">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h2 id={id + '-preview'} className="text-sm font-medium text-text-primary">{copy.preview}</h2>
            <button type="button" disabled={!columns.length || !preview.length} onClick={exportTable}
              className="rounded-md bg-accent px-3 py-2 text-xs font-medium text-white hover:bg-accent-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50">
              {copied === 'ok' ? copy.copied : copy.copy}
            </button>
          </div>
          {!preview.length ? <p className="text-sm text-text-muted">{copy.emptyRows}</p>
            : !columns.length ? <p className="text-sm text-text-muted">{copy.chooseFirst}</p>
            : (
              <>
                <p className="mb-2 text-xs text-text-muted">{copy.rowSummary(preview.length, dataset.values.length)}</p>
                <div role="region" aria-labelledby={id + '-preview'} tabIndex={0} className="overflow-x-auto rounded-md border border-surface-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-surface-2 text-text-primary">
                      <tr>
                        <th scope="col" className="px-2 py-2">{copy.row}</th>
                        {columns.map(({ label }) => <th key={label} scope="col" className="min-w-28 px-2 py-2"><span className="block max-w-xs break-all font-mono">{label}</span></th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {preview.map((record, index) => (
                        <tr key={index} className="border-t border-surface-2 text-text-primary">
                          <th scope="row" className="px-2 py-2 text-text-muted">{index + 1}</th>
                          {columns.map(({ label, path }) => {
                            const value = readField(record, path);
                            return (
                              <td key={label} className="max-w-xs px-2 py-2">
                                {value === undefined || value === '' ? <span className="text-text-muted">{value === undefined ? copy.missing : copy.empty}</span>
                                  : <span className="block max-h-32 overflow-y-auto whitespace-pre-wrap break-all font-mono">{String(value)}</span>}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-text-muted">{copy.notes}</p>
              </>
            )}
          {copied === 'error' && <p className="mt-2 text-xs text-error" role="alert">{copy.copyFailed}</p>}
          {copied === 'error' && columns.length > 0 && (
            <textarea aria-label={copy.tsv} readOnly rows={4} value={makeTsv(dataset, columns)} className={ctrl + ' mt-2 font-mono'} />
          )}
          <span className="sr-only" role="status">{copied === 'ok' ? copy.copied : ''}</span>
        </section>
      )}
    </div>
  );
}
