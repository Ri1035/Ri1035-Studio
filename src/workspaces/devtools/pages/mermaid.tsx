import { useCallback, useEffect, useRef, useState } from 'react'
import mermaid from 'mermaid'
import { HandoffMenu } from '../../../design-system/HandoffMenu'
import { svgTextToFile } from '../../../shared/canvasToFile'

mermaid.initialize({ startOnLoad: false, theme: 'default', securityLevel: 'strict' })

const EXAMPLES = {
  flowchart: `flowchart TD
    A[开始] --> B{条件判断}
    B -- 是 --> C[处理]
    B -- 否 --> D[结束]
    C --> D`,
  sequence: `sequenceDiagram
    participant U as 用户
    participant S as 服务器
    U->>S: 登录请求
    S-->>U: 返回 Token
    U->>S: 携带 Token 访问`,
  classDiagram: `classDiagram
    class Animal {
      +String name
      +eat() void
    }
    class Dog {
      +bark() void
    }
    Animal <|-- Dog`,
  state: `stateDiagram-v2
    [*] --> 待机
    待机 --> 运行中: 启动
    运行中 --> 待机: 停止
    运行中 --> 错误: 异常
    错误 --> 运行中: 恢复`,
  gantt: `gantt
    title 项目计划
    dateFormat YYYY-MM-DD
    section 开发
    编码 :a1, 2026-10-01, 10d
    测试 :a2, after a1, 5d`,
  pie: `pie title 浏览器份额
    "Chrome" : 62
    "Edge" : 13
    "Safari" : 11
    "其他" : 14`,
} as const

export default function MermaidTool() {
  const [input, setInput] = useState<string>(EXAMPLES.flowchart)
  const [svg, setSvg] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const renderIdRef = useRef(0)

  const render = useCallback(async () => {
    if (!input.trim()) return
    const id = `mmd-${++renderIdRef.current}`
    try {
      setBusy(true)
      const { svg: result } = await mermaid.render(id, input)
      setSvg(result)
      setError('')
    } catch (err) {
      setSvg('')
      setError(err instanceof Error ? err.message.replace(/\n/g, ' ').slice(0, 300) : '图表渲染失败，请检查语法')
    } finally {
      setBusy(false)
    }
  }, [input])

  const hasInput = Boolean(input.trim())
  const activeSvg = hasInput ? svg : ''
  const activeError = hasInput ? error : ''

  useEffect(() => {
    const timer = setTimeout(() => void render(), 400)
    return () => clearTimeout(timer)
  }, [render])

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <div>
        <div className="mb-2 flex flex-wrap gap-2">
          {Object.entries(EXAMPLES).map(([key, value]) => (
            <button
              key={key}
              type="button"
              onClick={() => setInput(value)}
              className={[
                'rounded-xl border border-[var(--sk-border-strong)] px-2 py-1 text-xs font-bold transition-colors',
                input === value ? 'bg-[#2192EB] text-white' : 'bg-[var(--sk-surface)] hover:bg-[#177FD1]/5',
              ].join(' ')}
            >
              {key}
            </button>
          ))}
        </div>
        <label className="mb-2 block text-sm font-bold" htmlFor="mmd-input">
          Mermaid 源码
        </label>
        <textarea
          id="mmd-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          spellCheck={false}
          className="h-[clamp(380px,58vh,680px)] w-full resize-y rounded-xl border border-[var(--sk-border-strong)] p-3 font-mono text-sm leading-relaxed outline-none focus:border-[#2192EB]"
        />
        <p className="mt-1 text-xs text-[var(--sk-text-3)]">
          支持 flowchart / sequence / class / state / gantt / pie 等图表语法。
        </p>
      </div>
      <div>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-bold">渲染结果</span>
          <div className="flex items-center gap-2">
            <HandoffMenu
              kind="svg"
              size="sm"
              sourceLabel="开发工具 · Mermaid 图表"
              disabled={!activeSvg}
              getFiles={() => (activeSvg ? [svgTextToFile(activeSvg, `diagram_${Date.now()}.svg`)] : [])}
            />
            <button
              type="button"
              onClick={() => {
                if (!activeSvg) return
                const a = document.createElement('a')
                a.href = URL.createObjectURL(new Blob([activeSvg], { type: 'image/svg+xml' }))
                a.download = `diagram_${Date.now()}.svg`
                a.click()
              }}
              disabled={!activeSvg}
              className="rounded-xl border border-transparent bg-[#2192EB] px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-[#177FD1] disabled:cursor-not-allowed disabled:opacity-40"
            >
              下载 SVG
            </button>
          </div>
        </div>
        <div className="min-h-[clamp(380px,58vh,680px)] overflow-auto rounded-xl border border-[var(--sk-border-strong)] bg-[var(--sk-surface)] p-4">
          {busy && !activeSvg ? (
            <p className="py-10 text-center text-sm text-[var(--sk-text-3)]">渲染中…</p>
          ) : activeSvg ? (
            <div dangerouslySetInnerHTML={{ __html: activeSvg }} />
          ) : (
            <p className="py-10 text-center text-sm text-[var(--sk-text-3)]">输入图表源码后自动渲染</p>
          )}
        </div>
        {activeError && <div className="mt-3 rounded border border-red-200 bg-red-50 p-3 text-sm font-bold text-red-600">{activeError}</div>}
      </div>
    </div>
  )
}
