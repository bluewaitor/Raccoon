import { useId, useMemo, useState } from 'react';
import { Explanation, InputPanel, OutputPanel } from '../../components/ToolLayout';
import { useT } from '../../i18n/context';
import { inspectJsonTime } from './logic';

const text = {
  zh: {
    input: 'JSON 输入', example: '载入示例', results: '时间字段',
    placeholder: '粘贴包含时间戳或日期的 JSON…', idle: '粘贴 JSON 后，时间字段会显示在这里。',
    invalid: 'JSON 格式有误，请检查双引号、逗号和括号。',
    size: '内容超过 100 万字符，请拆分后再检查。',
    none: '没有找到符合识别规则的时间字段。',
    count: '个匹配', truncated: '已跳过超长路径，或达到扫描上限（20,000 个节点／500 个匹配）；结果不完整。',
    local: '本地时间', utc: 'UTC 时间', original: '原值', calendar: '日历日期', noZone: '不涉及时区或时刻',
    assumed: '原值未带时区，按 UTC 读取', seconds: 'Unix 秒', milliseconds: 'Unix 毫秒',
    'date-only': '仅日期', 'date-time': '日期时间', copy: '复制结果',
    copied: '已复制识别结果', copyError: '自动复制失败，可以手动选中结果复制。',
    explain: '识别规则', rule1: '识别有效的 YYYY-MM-DD 和 ISO 风格的日期时间。日期值只显示原来的日历日期，不因时区改变。',
    rule2: '日期时间有偏移量时以原值为准；没有偏移量时按 UTC 读取。结果显示到毫秒，原值保留。',
    rule3: '数字只在 created_at、timestamp、startTime 等时间字段中识别。未注明单位时按常见秒／毫秒范围识别；普通字段的 ID、金额和计数不会被当成时间戳。',
    rule4: '只在浏览器内分析，保留原始 JSON。复制按钮仅复制识别结果。',
  },
  en: {
    input: 'JSON input', example: 'Load example', results: 'Time fields',
    placeholder: 'Paste JSON with timestamps or dates…', idle: 'Paste JSON to see the time fields here.',
    invalid: 'Invalid JSON. Check the quotation marks, commas, and brackets.',
    size: 'The input exceeds 1 million characters. Split it into smaller parts.',
    none: 'No time fields matched the recognition rules.',
    count: 'matches', truncated: 'Results are partial because of long paths or the scan limit (20,000 nodes / 500 matches).',
    local: 'Local time', utc: 'UTC time', original: 'Original', calendar: 'Calendar date', noZone: 'No time or time zone',
    assumed: 'No offset in the original; interpreted as UTC', seconds: 'Unix seconds', milliseconds: 'Unix milliseconds',
    'date-only': 'Date only', 'date-time': 'Date and time', copy: 'Copy results',
    copied: 'Time field results copied', copyError: 'Could not copy. You can select the results and copy manually.',
    explain: 'Recognition rules', rule1: 'Recognizes valid YYYY-MM-DD and ISO-style dates and times. Date-only values keep their calendar date without time zone conversion.',
    rule2: 'An explicit offset takes precedence. Without an offset, date-times are interpreted as UTC. Results display to the millisecond; the original stays intact.',
    rule3: 'Numeric epochs are only recognized in time-related fields like created_at, timestamp, and startTime. When the unit is absent, common Unix second/millisecond ranges are used. IDs, prices, and counts in ordinary fields are left alone.',
    rule4: 'Analysis stays in your browser and leaves the input unchanged. The copy button copies only the matched results.',
  },
} as const;

const sample = JSON.stringify({
  id: 1700000000,
  created_at: 1700000000,
  items: [{ expiresAt: 1700000000123 }],
  date: '2026-12-16',
  when: '2026-12-16T19:09:27+08:00',
}, null, 2);

const action = 'rounded-md border border-surface-2 bg-surface-2 px-2.5 py-1.5 text-xs font-medium text-text-primary transition-colors hover:bg-surface-0 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent';

export default function JsonTimeTool() {
  const { locale } = useT();
  const t = text[locale];
  const inputId = useId();
  const [input, setInput] = useState('');
  const [copy, setCopy] = useState<'ok' | 'error' | null>(null);
  const result = useMemo(() => inspectJsonTime(input), [input]);
  const scan = 'matches' in result ? result : null;
  const problem = 'error' in result ? result.error : undefined;

  function changeInput(value: string) {
    setInput(value);
    setCopy(null);
  }

  async function copyResults() {
    if (!scan?.matches.length) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(scan, null, 2));
      setCopy('ok');
    } catch {
      setCopy('error');
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid min-w-0 gap-4 lg:grid-cols-2">
        <InputPanel label={t.input} action={<button type="button" onClick={() => changeInput(sample)} className={action}>{t.example}</button>}>
          <label className="sr-only" htmlFor={inputId}>{t.input}</label>
          <textarea
            id={inputId}
            value={input}
            onChange={event => changeInput(event.target.value)}
            placeholder={t.placeholder}
            spellCheck={false}
            autoComplete="off"
            aria-invalid={problem === 'invalid' || problem === 'size'}
            className="block min-h-[19rem] w-full resize-y bg-surface-0 p-4 font-mono text-sm leading-relaxed text-text-primary placeholder:text-text-dim focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
          />
        </InputPanel>
        <OutputPanel label={t.results} action={<button type="button" onClick={() => void copyResults()} disabled={!scan?.matches.length} className={action}>{t.copy}</button>}>
          <div className="min-w-0 p-4">
            {problem === 'empty' && <p className="text-sm text-text-muted">{t.idle}</p>}
            {(problem === 'invalid' || problem === 'size') && <p className="rounded-md border border-error/20 bg-error-bg p-2.5 text-sm text-error" role="alert">{t[problem]}</p>}
            {scan && (
              <>
                <p className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-text-muted">
                  <span>{scan.matches.length} {t.count}</span>
                  <span className="break-all rounded-md bg-surface-2 px-2 py-1">{t.local} · {scan.timezone}</span>
                </p>
                {scan.truncated && <p className="mb-2 text-xs text-text-muted">{t.truncated}</p>}
                {!scan.matches.length && <p className="text-sm text-text-muted">{t.none}</p>}
                <ol className="space-y-2">
                  {scan.matches.map(match => (
                    <li key={match.path} className="min-w-0 rounded-lg border border-surface-2 bg-surface-0 p-3">
                      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-1">
                        <code className="min-w-0 break-all font-mono text-sm font-medium text-text-primary">{match.path}</code>
                        <span className="rounded bg-surface-2 px-1.5 py-0.5 text-[11px] text-text-muted">{t[match.kind]}</span>
                      </div>
                      <dl className="grid min-w-0 gap-1.5 text-xs text-text-muted">
                        <div className="min-w-0"><dt className="font-medium">{t.original}</dt><dd><code className="break-all text-text-secondary">{JSON.stringify(match.original)}</code></dd></div>
                        {match.kind === 'date-only' ? (
                          <div><dt className="font-medium">{t.calendar} · {t.noZone}</dt><dd><code className="text-text-primary">{match.calendarDate}</code></dd></div>
                        ) : (
                          <>
                            <div className="min-w-0"><dt className="font-medium">{t.local} · {match.offset}</dt><dd><code className="break-all text-text-primary">{match.local}</code></dd></div>
                            <div className="min-w-0"><dt className="font-medium">{t.utc}</dt><dd><code className="break-all text-text-primary">{match.utc}</code></dd></div>
                            {match.kind === 'date-time' && <div className="min-w-0"><dt className="font-medium">{t.milliseconds}</dt><dd><code className="break-all text-text-primary">{match.unixMilliseconds}</code></dd></div>}
                          </>
                        )}
                      </dl>
                      {match.kind !== 'date-only' && match.assumedUtc && <p className="mt-2 text-xs text-text-muted">{t.assumed}</p>}
                    </li>
                  ))}
                </ol>
              </>
            )}
            <p role="status" className={copy ? 'mt-3 text-xs text-text-muted' : 'sr-only'}>{copy === 'ok' ? t.copied : copy === 'error' ? t.copyError : ''}</p>
          </div>
        </OutputPanel>
      </div>
      <Explanation title={t.explain}>
        <ul className="list-disc space-y-1 pl-5 text-[13px] leading-relaxed text-text-muted">
          <li>{t.rule1}</li>
          <li>{t.rule2}</li>
          <li>{t.rule3}</li>
          <li>{t.rule4}</li>
        </ul>
      </Explanation>
    </div>
  );
}
