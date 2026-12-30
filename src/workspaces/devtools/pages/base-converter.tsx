import { useMemo, useState } from 'react'
import { CopyButton } from '../../../shared/CopyButton'

const RADIXES = [2, 8, 10, 16, 36] as const
type Radix = (typeof RADIXES)[number]

const LABELS: Record<Radix, { short: string; prefix: string }> = {
  2: { short: '二进制 (BIN · 2)', prefix: '0b' },
  8: { short: '八进制 (OCT · 8)', prefix: '0o' },
  10: { short: '十进制 (DEC · 10)', prefix: '' },
  16: { short: '十六进制 (HEX · 16)', prefix: '0x' },
  36: { short: '三十六进制 (36)', prefix: '' },
}

const DIGITS = '0123456789abcdefghijklmnopqrstuvwxyz'

function isValidDigits(input: string, radix: Radix): boolean {
  const clean = input.trim().replace(/_/g, '')
  if (clean === '' || clean === '-') return true
  const body = clean.startsWith('-') ? clean.slice(1) : clean
  if (body === '') return false
  for (const ch of body.toLowerCase()) {
    const idx = DIGITS.indexOf(ch)
    if (idx < 0 || idx >= radix) return false
  }
  return true
}

function parseBigIntRadix(input: string, from: Radix): bigint | null {
  const clean = input.trim().replace(/_/g, '')
  if (clean === '' || clean === '-') return null
  const negative = clean.startsWith('-')
  const body = (negative ? clean.slice(1) : clean).toLowerCase()
  let big = 0n
  const base = BigInt(from)
  for (const ch of body) {
    const idx = DIGITS.indexOf(ch)
    if (idx < 0 || idx >= from) return null
    big = big * base + BigInt(idx)
  }
  return negative ? -big : big
}

function formatBigIntRadix(value: bigint, to: Radix, upper: boolean): string {
  if (value === 0n) return '0'
  const negative = value < 0n
  let big = negative ? -value : value
  const base = BigInt(to)
  let out = ''
  while (big > 0n) {
    out = DIGITS[Number(big % base)] + out
    big /= base
  }
  const res = upper ? out.toUpperCase() : out
  return negative ? `-${res}` : res
}

export default function BaseConverter() {
  const [input, setInput] = useState('255')
  const [from, setFrom] = useState<Radix>(10)
  const [upper, setUpper] = useState(true)

  const valid = useMemo(() => isValidDigits(input, from), [input, from])
  const parsed = useMemo(() => (valid ? parseBigIntRadix(input, from) : null), [input, from, valid])

  const allResults = useMemo(() => {
    if (parsed === null) return []
    return RADIXES.map((r) => ({
      radix: r,
      label: LABELS[r].short,
      prefix: LABELS[r].prefix,
      value: formatBigIntRadix(parsed, r, upper),
    }))
  }, [parsed, upper])

  return (
    <div className="flex flex-1 flex-col gap-5">
      <div className="grid gap-4 lg:grid-cols-[1fr_240px]">
        <div>
          <label className="mb-2 block text-sm font-bold" htmlFor="base-input">
            输入数值（支持下划线分隔与任意精度 BigInt 大数）
          </label>
          <input
            id="base-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            spellCheck={false}
            placeholder="输入数字，如 255、1111_1111 或 FF"
            className="w-full rounded-xl border border-[var(--sk-border-strong)] px-3.5 py-2.5 font-mono text-lg outline-none focus:border-[#2192EB]"
          />
          {!valid && <p className="mt-2 text-sm font-bold text-red-600">输入包含当前源进制不支持的字符</p>}
        </div>

        <div>
          <label className="mb-2 block text-sm font-bold" htmlFor="base-from">
            源进制
          </label>
          <select
            id="base-from"
            value={from}
            onChange={(e) => setFrom(Number(e.target.value) as Radix)}
            className="w-full rounded-xl border border-[var(--sk-border-strong)] bg-[var(--sk-surface)] px-3 py-2.5 font-mono text-sm font-bold outline-none focus:border-[#2192EB]"
          >
            {RADIXES.map((r) => (
              <option key={r} value={r}>
                {LABELS[r].short}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            ['255', '10 进制 255', 10],
            ['1111_1111', '2 进制 8位满', 2],
            ['DEADBEEF', '16 进制 DEADBEEF', 16],
            ['9007199254740993', '超过安全整数大数', 10],
            ['-42', '负数 -42', 10],
          ] as [string, string, Radix][]
        ).map(([value, label, f]) => (
          <button
            key={label}
            type="button"
            onClick={() => {
              setInput(value)
              setFrom(f)
            }}
            className="rounded-xl border border-[var(--sk-border-strong)] bg-[var(--sk-surface)] px-3 py-1.5 text-xs font-bold transition-colors hover:bg-[#177FD1]/5"
          >
            {label}
          </button>
        ))}

        <label className="ml-auto flex cursor-pointer items-center gap-2 text-xs font-bold text-[var(--sk-text-2)]">
          <input
            type="checkbox"
            checked={upper}
            onChange={(e) => setUpper(e.target.checked)}
            className="h-4 w-4 accent-[#2192EB]"
          />
          字母大写
        </label>
      </div>

      {/* 五大进制全览卡片网格 */}
      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
        {allResults.map((item) => (
          <div
            key={item.radix}
            className={`rounded-xl border p-4 transition-colors ${
              item.radix === from
                ? 'border-[#2192EB] bg-[#2192EB]/8'
                : 'border-[var(--sk-border-strong)] bg-[var(--sk-surface-2)]'
            }`}
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[var(--sk-text-3)]">{item.label}</span>
              <CopyButton text={item.value} label="" className="px-2 py-0.5 text-xs" />
            </div>
            <p className="break-all font-mono text-lg font-bold">
              {item.prefix && <span className="mr-0.5 text-xs font-semibold opacity-45">{item.prefix}</span>}
              {item.value}
            </p>
          </div>
        ))}
      </div>
    </div>
  )
}
