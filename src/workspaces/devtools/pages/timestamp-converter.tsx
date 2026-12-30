import { useEffect, useMemo, useState } from 'react'
import { Pause, Play } from 'lucide-react'
import { CopyButton } from '../../../shared/CopyButton'
import { formatRelativeTime } from '../lib/timeFormat'

function formatLocal(d: Date): string {
  return d.toLocaleString('zh-CN', { hour12: false })
}

function formatUtc(d: Date): string {
  return d.toUTCString()
}

function toDatetimeLocalValue(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

/** 识别输入是秒(10位)还是毫秒(13位)时间戳 */
function parseTimestamp(input: string): { ts: number; unit: '秒' | '毫秒' } | null {
  const trimmed = input.trim()
  if (!/^-?\d{1,15}$/.test(trimmed)) return null
  const n = Number(trimmed)
  if (!Number.isFinite(n)) return null
  if (Math.abs(n) >= 1e12 || trimmed.replace('-', '').length >= 13) return { ts: n, unit: '毫秒' }
  return { ts: n * 1000, unit: '秒' }
}

export default function TimestampConverter() {
  const [now, setNow] = useState(() => Date.now())
  const [paused, setPaused] = useState(false)
  const [tsInput, setTsInput] = useState(() => String(Math.floor(Date.now() / 1000)))
  const [dateInput, setDateInput] = useState(() => toDatetimeLocalValue(new Date()))

  useEffect(() => {
    if (paused) return
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [paused])

  const parsed = useMemo(() => parseTimestamp(tsInput), [tsInput])
  const date = parsed ? new Date(parsed.ts) : null

  const dateToTs = useMemo(() => {
    if (!dateInput) return null
    const d = new Date(dateInput)
    if (Number.isNaN(d.getTime())) return null
    return { seconds: Math.floor(d.getTime() / 1000), millis: d.getTime(), iso: d.toISOString() }
  }, [dateInput])

  const nowSeconds = Math.floor(now / 1000)

  return (
    <div className="flex flex-1 flex-col gap-5">
      {/* 当前实时时钟栏 */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[var(--sk-border-strong)] bg-black p-4 text-white">
        <span className="text-xs font-bold uppercase tracking-widest text-white/55">当前时间戳</span>
        <span className="font-mono text-lg font-bold">{nowSeconds}</span>
        <CopyButton text={String(nowSeconds)} label="复制秒" className="px-2.5 py-1 text-xs" />
        <span className="font-mono text-sm text-white/65">({now} ms)</span>
        <CopyButton text={String(now)} label="复制毫秒" className="px-2.5 py-1 text-xs" />
        <span className="ml-auto flex items-center gap-3 text-sm text-white/80">
          <span className="font-mono">{formatLocal(new Date(now))}</span>
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            className="inline-flex items-center gap-1 rounded-lg border border-white/20 px-2.5 py-1 text-xs font-semibold text-white/90 hover:bg-white/10"
          >
            {paused ? <Play size={12} /> : <Pause size={12} />}
            {paused ? '继续' : '暂停'}
          </button>
        </span>
      </div>

      {/* 宽屏双栏：左 时间戳 → 日期，右 日期 → 时间戳 */}
      <div className="grid flex-1 gap-6 lg:grid-cols-2">
        <div className="space-y-4 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface-2)] p-4">
          <div className="flex items-center justify-between gap-2">
            <label className="text-sm font-bold" htmlFor="ts-input">
              时间戳 → 日期（自动识别秒 / 毫秒）
            </label>
            <button
              type="button"
              onClick={() => setTsInput(String(Math.floor(Date.now() / 1000)))}
              className="rounded-xl border border-[var(--sk-border-strong)] bg-[var(--sk-surface)] px-3 py-1 text-xs font-bold transition-colors hover:bg-[#177FD1]/5"
            >
              填入当前秒
            </button>
          </div>
          <input
            id="ts-input"
            value={tsInput}
            onChange={(e) => setTsInput(e.target.value)}
            spellCheck={false}
            placeholder="例如 1700000000 或 1700000000000"
            className="w-full rounded-xl border border-[var(--sk-border-strong)] px-3 py-2.5 font-mono text-sm outline-none focus:border-[#2192EB]"
          />

          {date && !Number.isNaN(date.getTime()) ? (
            <div className="space-y-2">
              {[
                ['识别单位', parsed!.unit],
                ['本地时间', formatLocal(date)],
                ['UTC 时间', formatUtc(date)],
                ['ISO 8601', date.toISOString()],
                ['相对时间', formatRelativeTime(parsed!.ts, now)],
                ['星期与年份', `${date.getFullYear()} 年 · ${date.toLocaleDateString('zh-CN', { weekday: 'long' })}`],
              ].map(([label, value]) => (
                <div
                  key={label}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[var(--sk-border-strong)] bg-[var(--sk-surface)] px-3.5 py-2"
                >
                  <span className="text-xs font-bold text-[var(--sk-text-3)]">{label}</span>
                  <span className="flex items-center gap-2 font-mono text-xs sm:text-sm">
                    <span>{value}</span>
                    {label !== '识别单位' && <CopyButton text={value} label="" className="px-2 py-0.5 text-xs" />}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            tsInput !== '' && <p className="text-sm font-bold text-red-600">请输入合法的数字时间戳</p>
          )}
        </div>

        <div className="space-y-4 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface-2)] p-4">
          <div className="flex items-center justify-between gap-2">
            <label className="text-sm font-bold" htmlFor="date-input">
              日期 → 时间戳（本地时区）
            </label>
            <button
              type="button"
              onClick={() => setDateInput(toDatetimeLocalValue(new Date()))}
              className="rounded-xl border border-[var(--sk-border-strong)] bg-[var(--sk-surface)] px-3 py-1 text-xs font-bold transition-colors hover:bg-[#177FD1]/5"
            >
              回到现在
            </button>
          </div>
          <input
            id="date-input"
            type="datetime-local"
            step="1"
            value={dateInput}
            onChange={(e) => setDateInput(e.target.value)}
            className="w-full rounded-xl border border-[var(--sk-border-strong)] px-3 py-2.5 font-mono text-sm outline-none focus:border-[#2192EB]"
          />

          {dateToTs ? (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-4 rounded-xl border border-transparent bg-[#2192EB] px-4 py-3 text-white">
                <span className="text-xs font-bold text-white/80">秒级 (10 位)</span>
                <span className="flex items-center gap-2 font-mono text-lg font-bold">
                  {dateToTs.seconds}
                  <CopyButton text={String(dateToTs.seconds)} label="" className="px-2 py-1 text-xs" />
                </span>
              </div>
              <div className="flex items-center justify-between gap-4 rounded-xl border border-[var(--sk-border-strong)] bg-[var(--sk-surface)] px-4 py-3">
                <span className="text-xs font-bold text-[var(--sk-text-3)]">毫秒级 (13 位)</span>
                <span className="flex items-center gap-2 font-mono text-base font-bold">
                  {dateToTs.millis}
                  <CopyButton text={String(dateToTs.millis)} label="" className="px-2 py-1 text-xs" />
                </span>
              </div>
              <div className="flex items-center justify-between gap-4 rounded-xl border border-[var(--sk-border-strong)] bg-[var(--sk-surface)] px-4 py-2.5">
                <span className="text-xs font-bold text-[var(--sk-text-3)]">ISO 8601</span>
                <span className="flex items-center gap-2 font-mono text-xs sm:text-sm">
                  {dateToTs.iso}
                  <CopyButton text={dateToTs.iso} label="" className="px-2 py-0.5 text-xs" />
                </span>
              </div>
            </div>
          ) : (
            dateInput !== '' && <p className="text-sm font-bold text-red-600">无效的日期时间</p>
          )}
        </div>
      </div>
    </div>
  )
}
