import { useMemo, useState } from 'react'
import { CronExpressionParser } from 'cron-parser'
import cronstrue from 'cronstrue/i18n'
import { CopyButton } from '../../../shared/CopyButton'

const PRESETS: [string, string][] = [
  ['*/5 * * * *', '每 5 分钟'],
  ['0 * * * *', '每小时整点'],
  ['0 8 * * *', '每天 08:00'],
  ['0 9 * * 1-5', '工作日 09:00'],
  ['30 2 * * 1', '每周一 02:30'],
  ['0 0 1 * *', '每月 1 号 00:00'],
  ['0 0 * * 0', '每周日 00:00'],
]

const FIELDS = [
  { name: '分', range: '0-59' },
  { name: '时', range: '0-23' },
  { name: '日', range: '1-31' },
  { name: '月', range: '1-12' },
  { name: '周', range: '0-6 (0=周日)' },
] as const

export default function CrontabTool() {
  const [expr, setExpr] = useState('*/5 * * * *')

  const parts = useMemo(() => expr.trim().split(/\s+/), [expr])

  const result = useMemo(() => {
    const trimmed = expr.trim()
    if (!trimmed) return null
    try {
      const interval = CronExpressionParser.parse(trimmed)
      const next10: string[] = []
      for (let i = 0; i < 10; i++) {
        const d = interval.next().toDate()
        next10.push(d.toLocaleString('zh-CN', { hour12: false, weekday: 'short' }))
      }
      return {
        description: cronstrue.toString(trimmed, { locale: 'zh_CN' }),
        next: next10,
      }
    } catch (err) {
      return { error: err instanceof Error ? err.message : String(err) }
    }
  }, [expr])

  return (
    <div className="grid flex-1 gap-6 lg:grid-cols-2">
      <div className="space-y-5">
        <div>
          <label className="mb-2 block text-sm font-bold" htmlFor="cron-input">
            Cron 表达式（分 时 日 月 周）
          </label>
          <input
            id="cron-input"
            value={expr}
            onChange={(e) => setExpr(e.target.value)}
            spellCheck={false}
            placeholder="例如 */5 * * * *"
            className="w-full rounded-xl border border-[var(--sk-border-strong)] px-3.5 py-2.5 font-mono text-lg outline-none focus:border-[#2192EB]"
          />
        </div>

        {/* 5 段字段位实时拆解 */}
        <div className="grid grid-cols-5 gap-2">
          {FIELDS.map((f, idx) => (
            <div
              key={f.name}
              className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface-2)] px-2 py-2.5 text-center"
            >
              <div className="font-mono text-base font-bold text-[#2192EB]">{parts[idx] ?? '—'}</div>
              <div className="mt-1 text-xs font-bold">{f.name}</div>
              <div className="text-[10.5px] text-[var(--sk-text-3)]">{f.range}</div>
            </div>
          ))}
        </div>

        <div>
          <div className="mb-2 text-xs font-bold text-[var(--sk-text-3)]">常用定时模板</div>
          <div className="flex flex-wrap gap-2">
            {PRESETS.map(([cron, label]) => (
              <button
                key={cron}
                type="button"
                onClick={() => setExpr(cron)}
                className={[
                  'rounded-xl border border-[var(--sk-border-strong)] px-2.5 py-1.5 font-mono text-xs font-bold transition-colors',
                  expr.trim() === cron
                    ? 'bg-[#2192EB] text-white border-transparent'
                    : 'bg-[var(--sk-surface)] hover:bg-[#177FD1]/5',
                ].join(' ')}
              >
                {label} · {cron}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="space-y-4">
        {result && 'error' in result ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-bold text-red-600">
            表达式无效：{result.error}
          </div>
        ) : (
          result && (
            <>
              <div className="rounded-xl border border-[var(--sk-border-strong)] bg-black p-4 text-white">
                <div className="mb-1 flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-widest text-white/55">中文可读语义</span>
                  <CopyButton text={result.description} />
                </div>
                <p className="text-lg font-bold">{result.description}</p>
              </div>
              <div className="rounded-xl border border-[var(--sk-border-strong)] bg-[var(--sk-surface-2)] px-4 py-3">
                <div className="mb-2 text-sm font-bold text-[var(--sk-text-3)]">未来 10 次执行时间（本地时区）</div>
                <ul className="space-y-1 font-mono text-sm">
                  {result.next.map((t, i) => (
                    <li key={i} className="flex items-center justify-between gap-3 rounded-lg px-2.5 py-1 hover:bg-[var(--sk-surface)]">
                      <span className="text-xs text-[var(--sk-text-3)]">#{String(i + 1).padStart(2, '0')}</span>
                      <span>{t}</span>
                      <CopyButton text={t} label="" className="px-2 py-0.5 text-xs" />
                    </li>
                  ))}
                </ul>
              </div>
            </>
          )
        )}
      </div>
    </div>
  )
}
