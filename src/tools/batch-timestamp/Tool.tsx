import { useId, useMemo, useState } from 'react';
import { Explanation, InputPanel, OutputPanel } from '../../components/ToolLayout';
import { useT } from '../../i18n/context';
import type { TimestampUnit } from '../timestamp/logic';
import { batchToTsv, convertTimestampBatch, type BatchTsvLabels } from './logic';

const copyClass = 'rounded-md border border-surface-2 bg-surface-2 px-2.5 py-1.5 text-xs font-medium text-text-primary transition-colors hover:bg-surface-0 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent';

const text = {
  zh: {
    input: '时间列表', output: '转换结果', unit: '单位', auto: '自动识别', seconds: '秒', milliseconds: '毫秒',
    example: '载入示例', placeholder: '一行填一个时间戳或日期，例如 1700000000',
    note: '一行一个值，空行跳过。最多处理 500 个非空行或 20 万字符。',
    timezone: '浏览器时区', empty: '粘贴时间列表，结果会按原来的顺序显示。',
    clipped: '只转换前 500 个非空行。其余请拆分后再粘贴。',
    tooLarge: '输入超过 20 万字符，请拆分后再粘贴。',
    valid: '成功', invalid: '有误', line: '第 {line} 行',
    local: '本地时间', utc: 'UTC 时间', unix: 'Unix 时间戳',
    copy: '复制 TSV', copied: '已复制，可直接粘贴到表格。', copyError: '自动复制失败，请检查浏览器的剪贴板权限。',
    rules: '转换规则',
    rulesList: [
      '自动识别使用绝对值 100 亿作分界，小于它按秒解析，其余按毫秒；有歧义时可指定单位。',
      '支持 YYYY-MM-DD 与 ISO 风格日期时间。没有时区的日期时间按 UTC 读取，仅日期按 UTC 当天零时读取。',
      '保留顺序、重复值和原行号。无效值单独标记；复制 TSV 时也保留这些行，便于回查。',
    ],
    tsv: {
      headers: ['行号', '原值', '输入类型', '本地时间', 'UTC 时间', 'Unix 秒', 'Unix 毫秒', '提示'],
      kinds: { seconds: 'Unix 秒', milliseconds: 'Unix 毫秒', iso: 'ISO 日期时间' },
      issues: { invalid: '无法识别，请输入时间戳或有效的 ISO 日期时间。', lineTooLong: '单行超过 4096 字符。' },
      assumedUtc: '原值未带时区，按 UTC 读取',
    },
  },
  en: {
    input: 'Time list', output: 'Conversion results', unit: 'Unit', auto: 'Auto-detect', seconds: 'Seconds', milliseconds: 'Milliseconds',
    example: 'Load example', placeholder: 'One timestamp or date per line, e.g. 1700000000',
    note: 'One value per line. Empty lines are skipped. Up to 500 values and 200,000 characters.',
    timezone: 'Browser time zone', empty: 'Paste a list of times to see the results in their original order.',
    clipped: 'Only the first 500 nonempty lines were converted. Split the rest into another batch.',
    tooLarge: 'The input exceeds 200,000 characters. Split it into smaller batches.',
    valid: 'converted', invalid: 'invalid', line: 'Line {line}',
    local: 'Local time', utc: 'UTC time', unix: 'Unix timestamp',
    copy: 'Copy TSV', copied: 'Copied. Paste into a spreadsheet.', copyError: 'Could not copy. Check the browser’s clipboard permissions.',
    rules: 'Conversion rules',
    rulesList: [
      'Auto mode treats absolute values below 10 billion as seconds and the rest as milliseconds. Choose a unit for ambiguous inputs.',
      'Supports YYYY-MM-DD and ISO-style date-times. Missing offsets are read as UTC; a date alone starts at UTC midnight.',
      'Order, duplicates and original line numbers are retained. Invalid lines are reported individually and included in the exported table.',
    ],
    tsv: {
      headers: ['Line', 'Original', 'Input type', 'Local time', 'UTC time', 'Unix seconds', 'Unix milliseconds', 'Note'],
      kinds: { seconds: 'Unix seconds', milliseconds: 'Unix milliseconds', iso: 'ISO date and time' },
      issues: { invalid: 'Not a recognized timestamp or valid ISO date and time.', lineTooLong: 'This line exceeds 4,096 characters.' },
      assumedUtc: 'No offset in original; read as UTC',
    },
  },
} as const satisfies Record<string, { tsv: BatchTsvLabels } & Record<string, unknown>>;

const sample = ['1700000000', '1700000000123', '2026-12-16T19:09:27+08:00'].join('\n');

export default function BatchTimestampTool() {
  const { locale } = useT();
  const t = text[locale];
  const inputId = useId();
  const hintId = useId();
  const [input, setInput] = useState('');
  const [unit, setUnit] = useState<TimestampUnit>('auto');
  const [copyState, setCopyState] = useState<'copied' | 'copyError' | null>(null);
  const result = useMemo(() => convertTimestampBatch(input, unit), [input, unit]);
  const data = 'rows' in result ? result : null;
  const count = data?.rows.filter(row => !('issue' in row)).length ?? 0;

  function changeInput(value: string) {
    setCopyState(null);
    setInput(value);
  }

  async function copyResults() {
    if (!data?.rows.length) return;
    try {
      await navigator.clipboard.writeText(batchToTsv(data.rows, t.tsv));
      setCopyState('copied');
    } catch {
      setCopyState('copyError');
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
        <InputPanel label={t.input} action={<button type="button" onClick={() => { setUnit('auto'); changeInput(sample); }} className={copyClass}>{t.example}</button>}>
          <div className="border-b border-surface-2 px-4 py-3">
            <label className="flex flex-wrap items-center gap-2 text-sm font-medium text-text-primary">
              {t.unit}
              <select
                value={unit}
                onChange={event => { setUnit(event.target.value as TimestampUnit); setCopyState(null); }}
                className="rounded-md border border-surface-2 bg-surface-0 px-2 py-1.5 text-xs text-text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
              >
                <option value="auto">{t.auto}</option>
                <option value="seconds">{t.seconds}</option>
                <option value="milliseconds">{t.milliseconds}</option>
              </select>
            </label>
            <p id={hintId} className="mt-2 text-xs leading-relaxed text-text-muted">{t.note}</p>
          </div>
          <label htmlFor={inputId} className="sr-only">{t.input}</label>
          <textarea
            id={inputId}
            value={input}
            onChange={event => changeInput(event.target.value)}
            placeholder={t.placeholder}
            spellCheck={false}
            autoComplete="off"
            aria-describedby={hintId}
            aria-invalid={!data}
            className="block min-h-[16rem] w-full resize-y bg-surface-0 p-4 font-mono text-sm leading-relaxed text-text-primary placeholder:text-text-dim focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
          />
        </InputPanel>
        <OutputPanel label={t.output} action={<button type="button" onClick={() => void copyResults()} disabled={!data?.rows.length} className={copyClass}>{t.copy}</button>}>
          <div className="min-w-0 p-4">
            {!data && <p className="rounded-md border border-error/20 bg-error-bg p-2.5 text-sm text-error" role="alert">{t.tooLarge}</p>}
            {data && (
              <>
                {!data.rows.length ? <p className="text-sm text-text-muted">{t.empty}</p> : (
                  <p className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-text-muted">
                    <span>{count} {t.valid} · {data.rows.length - count} {t.invalid}</span>
                    <span className="break-all rounded-md bg-surface-2 px-2 py-1">{t.timezone} · {data.timezone}</span>
                  </p>
                )}
                {data.truncated && <p className="mb-2 text-xs text-text-muted">{t.clipped}</p>}
                <ol className="space-y-2">
                  {data.rows.map(row => (
                    <li key={row.line} className="min-w-0 rounded-lg border border-surface-2 bg-surface-0 p-3">
                      <div className="mb-2 flex min-w-0 flex-wrap items-baseline gap-1.5">
                        <span className="shrink-0 rounded bg-surface-2 px-1.5 py-0.5 text-[11px] text-text-muted">{t.line.replace('{line}', String(row.line))}</span>
                        <code className="min-w-0 break-all text-sm font-medium text-text-primary">{row.original.length > 160 ? row.original.slice(0, 160) + '…' : row.original}</code>
                        {!('issue' in row) && <span className="rounded bg-surface-2 px-1.5 py-0.5 text-[11px] text-text-muted">{t.tsv.kinds[row.kind]}</span>}
                      </div>
                      {'issue' in row ? <p className="text-xs text-error">{t.tsv.issues[row.issue]}</p> : (
                        <>
                          <dl className="grid min-w-0 gap-1.5 text-xs text-text-muted">
                            <div className="min-w-0"><dt className="font-medium">{t.local}</dt><dd><code className="break-all text-text-primary">{row.local}</code></dd></div>
                            <div className="min-w-0"><dt className="font-medium">{t.utc}</dt><dd><code className="break-all text-text-primary">{row.utc}</code></dd></div>
                            <div className="min-w-0"><dt className="font-medium">{t.unix}</dt><dd className="break-all"><code className="text-text-secondary">{row.seconds} s · {row.milliseconds} ms</code></dd></div>
                          </dl>
                          {row.assumedUtc && <p className="mt-2 text-xs text-text-muted">{t.tsv.assumedUtc}</p>}
                        </>
                      )}
                    </li>
                  ))}
                </ol>
              </>
            )}
            <p role="status" className={copyState ? 'mt-3 text-xs text-text-muted' : 'sr-only'}>{copyState ? t[copyState] : ''}</p>
          </div>
        </OutputPanel>
      </div>
      <Explanation title={t.rules}>
        <ul className="list-disc space-y-1 pl-5 text-[13px] leading-relaxed text-text-muted">
          {t.rulesList.map(rule => <li key={rule}>{rule}</li>)}
        </ul>
      </Explanation>
    </div>
  );
}
