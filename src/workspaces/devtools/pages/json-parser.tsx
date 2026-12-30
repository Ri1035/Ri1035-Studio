import { useMemo, useState } from 'react'
import { CopyButton } from '../../../shared/CopyButton'

type Output = { text: string; error?: string }

const SAMPLE_JSON = JSON.stringify(
  {
    name: 'Ri1035-Studio',
    mode: 'local-only',
    workspaces: ['矢量与图标', '图片工坊', '音视频', '开发工具'],
    features: { crossOriginIsolated: true, zeroUpload: true },
  },
  null,
  2,
)

function sortKeysDeep(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeysDeep)
  if (value && typeof value === 'object') {
    const sorted: Record<string, unknown> = {}
    for (const k of Object.keys(value as Record<string, unknown>).sort()) {
      sorted[k] = sortKeysDeep((value as Record<string, unknown>)[k])
    }
    return sorted
  }
  return value
}

/** 解析 JSON 并给出可读的错误定位 */
function parseJson(input: string, sortKeys = false): Output {
  const trimmed = input.trim()
  if (!trimmed) return { text: '' }
  try {
    const parsed = JSON.parse(trimmed)
    const normalized = sortKeys ? sortKeysDeep(parsed) : parsed
    return { text: JSON.stringify(normalized, null, 2) }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    const match = /position (\d+)/.exec(message)
    if (match) {
      const pos = Number(match[1])
      const before = trimmed.slice(0, pos)
      const line = before.split('\n').length
      const column = pos - before.lastIndexOf('\n')
      return { text: '', error: `${message}（第 ${line} 行，第 ${column} 列）` }
    }
    return { text: '', error: message }
  }
}

export default function JsonParser() {
  const [input, setInput] = useState('')
  const [output, setOutput] = useState<Output>({ text: '' })

  const stats = useMemo(() => {
    if (!output.text) return null
    return {
      bytes: new Blob([output.text]).size,
      lines: output.text.split('\n').length,
    }
  }, [output.text])

  const handleFormat = () => setOutput(parseJson(input, false))
  const handleSortFormat = () => setOutput(parseJson(input, true))
  const handleMinify = () => {
    const trimmed = input.trim()
    if (!trimmed) {
      setOutput({ text: '' })
      return
    }
    try {
      setOutput({ text: JSON.stringify(JSON.parse(trimmed)) })
    } catch (err) {
      setOutput({ text: '', error: err instanceof Error ? err.message : String(err) })
    }
  }
  const handleEscape = () => {
    if (!input) {
      setOutput({ text: '' })
      return
    }
    setOutput({ text: JSON.stringify(input) })
  }
  const handleUnescape = () => {
    const trimmed = input.trim()
    if (!trimmed) {
      setOutput({ text: '' })
      return
    }
    try {
      const unescaped = JSON.parse(trimmed)
      if (typeof unescaped === 'string') {
        try {
          setOutput({ text: JSON.stringify(JSON.parse(unescaped), null, 2) })
        } catch {
          setOutput({ text: unescaped })
        }
      } else {
        setOutput({ text: JSON.stringify(unescaped, null, 2) })
      }
    } catch (err) {
      setOutput({ text: '', error: `反转义失败：${err instanceof Error ? err.message : String(err)}` })
    }
  }

  return (
    <div className="flex flex-1 flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleFormat}
          className="rounded-xl border border-transparent bg-[#2192EB] px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-[#177FD1]"
        >
          格式化
        </button>
        <button
          type="button"
          onClick={handleMinify}
          className="rounded-xl border border-[var(--sk-border-strong)] bg-[var(--sk-surface)] px-3.5 py-2 text-sm font-bold transition-colors hover:bg-[#177FD1]/5"
        >
          压缩
        </button>
        <button
          type="button"
          onClick={handleSortFormat}
          className="rounded-xl border border-[var(--sk-border-strong)] bg-[var(--sk-surface)] px-3.5 py-2 text-sm font-bold transition-colors hover:bg-[#177FD1]/5"
        >
          键名排序
        </button>
        <button
          type="button"
          onClick={handleEscape}
          className="rounded-xl border border-[var(--sk-border-strong)] bg-[var(--sk-surface)] px-3.5 py-2 text-sm font-bold transition-colors hover:bg-[#177FD1]/5"
        >
          转义
        </button>
        <button
          type="button"
          onClick={handleUnescape}
          className="rounded-xl border border-[var(--sk-border-strong)] bg-[var(--sk-surface)] px-3.5 py-2 text-sm font-bold transition-colors hover:bg-[#177FD1]/5"
        >
          反转义
        </button>
        <button
          type="button"
          onClick={() => {
            setInput(SAMPLE_JSON)
            setOutput(parseJson(SAMPLE_JSON))
          }}
          className="rounded-xl border border-[var(--sk-border-strong)] bg-[var(--sk-surface)] px-3.5 py-2 text-sm font-bold transition-colors hover:bg-[#177FD1]/5"
        >
          载入示例
        </button>
        {input && (
          <button
            type="button"
            onClick={() => {
              setInput('')
              setOutput({ text: '' })
            }}
            className="rounded-xl border border-[var(--sk-border-strong)] bg-[var(--sk-surface)] px-3.5 py-2 text-sm font-bold text-[var(--sk-text-2)] transition-colors hover:bg-[#177FD1]/5"
          >
            清空
          </button>
        )}
        <span className="ml-auto text-xs font-bold text-[var(--sk-text-3)]">
          {stats ? `${stats.bytes} 字节 · ${stats.lines} 行` : '等待输入'}
        </span>
      </div>

      <div className="grid flex-1 gap-5 lg:grid-cols-2">
        <div className="flex flex-col">
          <label className="mb-2 block text-sm font-bold" htmlFor="json-input">
            输入 JSON
          </label>
          <textarea
            id="json-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            spellCheck={false}
            placeholder='粘贴 JSON 内容，例如：{"name": "Ri1035-Studio", "modules": 4}'
            className="min-h-[clamp(300px,52vh,620px)] w-full flex-1 resize-y rounded-xl border border-[var(--sk-border-strong)] p-3.5 font-mono text-sm leading-relaxed outline-none focus:border-[#2192EB]"
          />
        </div>

        <div className="flex flex-col">
          <div className="mb-2 flex items-center justify-between">
            <label className="text-sm font-bold" htmlFor="json-output">
              输出结果
            </label>
            {output.text && <CopyButton text={output.text} />}
          </div>
          {output.error ? (
            <div className="min-h-[clamp(300px,52vh,620px)] flex-1 rounded-xl border border-red-200 bg-red-50 p-4 font-mono text-sm font-bold text-red-600">
              {output.error}
            </div>
          ) : (
            <pre
              id="json-output"
              className="min-h-[clamp(300px,52vh,620px)] max-h-[70vh] flex-1 overflow-auto rounded-xl border border-[var(--sk-border-strong)] bg-black p-3.5 font-mono text-xs leading-relaxed text-white"
            >
              {output.text || '格式化、压缩、键名排序或转反转义结果将显示在这里'}
            </pre>
          )}
        </div>
      </div>
    </div>
  )
}
