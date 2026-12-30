import { useMemo, useState } from 'react'
import { CopyButton } from '../../../shared/CopyButton'

const DEFAULT_HTML = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <title>预览示例</title>
  <style>
    body { font-family: system-ui, sans-serif; padding: 24px; color: #1d1d1f; }
    h1 { color: #2192EB; }
    button { padding: 8px 16px; border: 1px solid rgba(0, 0, 0, 0.12); border-radius: 10px; background: #2192EB; color: white; font-weight: 600; cursor: pointer; }
  </style>
</head>
<body>
  <h1>Hello Ri1035-Studio</h1>
  <p>在左侧编辑 HTML，右侧实时预览。</p>
  <button onclick="this.textContent = '点击了 ' + new Date().toLocaleTimeString()">点我</button>
</body>
</html>`

export default function HtmlPreviewTool() {
  const [code, setCode] = useState(DEFAULT_HTML)
  const [nonce, setNonce] = useState(0)

  const srcDoc = useMemo(() => code, [code])

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => setCode(DEFAULT_HTML)}
          className="rounded-xl border border-[var(--sk-border-strong)] bg-[var(--sk-surface)] px-3 py-1.5 text-sm font-bold transition-colors hover:bg-[#177FD1]/5"
        >
          恢复示例
        </button>
        <button
          type="button"
          onClick={() => setNonce((n) => n + 1)}
          className="rounded border border-transparent bg-[#2192EB] px-3 py-1.5 text-sm font-bold text-white transition-colors hover:bg-[#177FD1]"
        >
          刷新预览
        </button>
        <CopyButton text={code} className="ml-auto" />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div>
          <label className="mb-2 block text-sm font-bold" htmlFor="html-code">
            HTML 代码（实时渲染）
          </label>
          <textarea
            id="html-code"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            spellCheck={false}
            className="h-[clamp(420px,62vh,760px)] w-full resize-y rounded-xl border border-[var(--sk-border-strong)] bg-black p-3 font-mono text-xs leading-relaxed text-white outline-none focus:border-[#2192EB]"
          />
        </div>
        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-sm font-bold">实时预览</span>
            <span className="text-xs text-[var(--sk-text-3)]">iframe 沙箱运行</span>
          </div>
          <iframe
            key={nonce}
            title="HTML 预览"
            sandbox="allow-scripts allow-modals"
            srcDoc={srcDoc}
            className="h-[clamp(420px,62vh,760px)] w-full rounded-xl border border-[var(--sk-border-strong)] bg-[var(--sk-surface)]"
          />
        </div>
      </div>

      <p className="text-xs text-[var(--sk-text-3)]">
        说明：预览在 sandbox iframe 中运行，仅允许脚本与弹窗；外部资源与表单提交被隔离，保证安全。
      </p>
    </div>
  )
}
