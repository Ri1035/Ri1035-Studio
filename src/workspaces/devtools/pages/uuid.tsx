import { useCallback, useMemo, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { CopyButton } from '../../../shared/CopyButton'

const COUNT_OPTIONS = [1, 5, 10, 25, 50, 100] as const

function generateBatch(count: number): string[] {
  const list: string[] = []
  const seen = new Set<string>()
  while (seen.size < count) {
    const id = crypto.randomUUID()
    if (!seen.has(id)) {
      seen.add(id)
      list.push(id)
    }
  }
  return list
}

export default function UuidTool() {
  const [count, setCount] = useState<number>(5)
  const [uppercase, setUppercase] = useState(false)
  const [noHyphens, setNoHyphens] = useState(false)
  const [asJsonArray, setAsJsonArray] = useState(false)
  const [rawIds, setRawIds] = useState<string[]>(() => generateBatch(5))

  const regenerate = useCallback((nextCount = count) => {
    setRawIds(generateBatch(nextCount))
  }, [count])

  const uuids = useMemo(
    () =>
      rawIds.map((id) => {
        const stripped = noHyphens ? id.replace(/-/g, '') : id
        return uppercase ? stripped.toUpperCase() : stripped
      }),
    [rawIds, uppercase, noHyphens],
  )

  const allText = useMemo(
    () => (asJsonArray ? JSON.stringify(uuids, null, 2) : uuids.join('\n')),
    [uuids, asJsonArray],
  )

  return (
    <div className="flex flex-1 flex-col gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap gap-1.5">
          {COUNT_OPTIONS.map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => {
                setCount(n)
                regenerate(n)
              }}
              className={[
                'rounded-xl border border-[var(--sk-border-strong)] px-3.5 py-2 font-mono text-sm font-bold transition-colors',
                count === n ? 'bg-[#2192EB] text-white border-transparent' : 'bg-[var(--sk-surface)] hover:bg-[#177FD1]/5',
              ].join(' ')}
            >
              ×{n}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => regenerate(count)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-transparent bg-[#2192EB] px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-[#177FD1]"
        >
          <RefreshCw size={14} />
          重新生成
        </button>

        <div className="ml-auto flex flex-wrap items-center gap-4 text-sm font-bold">
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={uppercase}
              onChange={(e) => setUppercase(e.target.checked)}
              className="h-4 w-4 accent-[#2192EB]"
            />
            大写
          </label>
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={noHyphens}
              onChange={(e) => setNoHyphens(e.target.checked)}
              className="h-4 w-4 accent-[#2192EB]"
            />
            去连字符 (32位)
          </label>
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={asJsonArray}
              onChange={(e) => setAsJsonArray(e.target.checked)}
              className="h-4 w-4 accent-[#2192EB]"
            />
            JSON 数组
          </label>
        </div>
      </div>

      <div className="flex-1 rounded-xl border border-[var(--sk-border-strong)] bg-black p-4 text-white">
        <div className="mb-3 flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-widest text-white/55">
            UUID v4（CSPRNG · 共 {uuids.length} 条）
          </span>
          <CopyButton text={allText} label="复制全部" />
        </div>
        {asJsonArray ? (
          <pre className="max-h-[58vh] overflow-auto font-mono text-xs leading-relaxed text-white">{allText}</pre>
        ) : (
          <ul className="max-h-[58vh] space-y-1.5 overflow-auto font-mono text-sm">
            {uuids.map((id) => (
              <li key={id} className="flex items-center justify-between gap-3 rounded-lg px-2.5 py-1.5 hover:bg-white/10">
                <span className="truncate">{id}</span>
                <CopyButton text={id} label="" className="shrink-0 px-2 py-0.5 text-xs" />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
