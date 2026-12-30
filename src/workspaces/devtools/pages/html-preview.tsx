import { useMemo, useState } from 'react'
import { Download, Monitor, Smartphone, Tablet } from 'lucide-react'
import { CopyButton } from '../../../shared/CopyButton'

type ViewportPreset = 'desktop' | 'tablet' | 'mobile'

const VIEWPORTS: ReadonlyArray<{ id: ViewportPreset; label: string; width: string; icon: typeof Monitor }> = [
  { id: 'desktop', label: '桌面 100%', width: '100%', icon: Monitor },
  { id: 'tablet', label: '平板 768px', width: '768px', icon: Tablet },
  { id: 'mobile', label: '手机 390px', width: '390px', icon: Smartphone },
]

const DEFAULT_HTML = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <title>预览示例</title>
  <style>
    body { font-family: system-ui, sans-serif; padding: 24px; color: #1d1d1f; margin: 0; }
    h1 { color: #2192EB; margin-top: 0; }
    button { padding: 8px 16px; border: 1px solid rgba(0, 0, 0, 0.12); border-radius: 10px; background: #2192EB; color: white; font-weight: 600; cursor: pointer; }
  </style>
</head>
<body>
  <h1>Hello Ri1035-Studio</h1>
  <p>在左侧编辑 HTML，右侧可切换桌面 / 平板 / 手机三档视口实时预览。</p>
  <button onclick="this.textContent = '点击了 ' + new Date().toLocaleTimeString()">点我测试交互</button>
</body>
</html>`

export default function HtmlPreviewTool() {
  const [code, setCode] = useState(DEFAULT_HTML)
  const [nonce, setNonce] = useState(0)
  const [viewport, setViewport] = useState<ViewportPreset>('desktop')

  const srcDoc = useMemo(() => code, [code])
  const currentVp = VIEWPORTS.find((v) => v.id === viewport) ?? VIEWPORTS[0]

  const downloadHtml = () => {
    const url = URL.createObjectURL(new Blob([code], { type: 'text/html;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `preview_${Date.now()}.html`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={() => setCode(DEFAULT_HTML)}
          className="rounded-xl border border-[var(--sk-border-strong)] bg-[var(--sk-surface)] px-3 py-1.5 text-xs font-bold transition-colors hover:bg-[#177FD1]/5"
        >
          恢复示例
        </button>
        <button
          type="button"
          onClick={() => setNonce((n) => n + 1)}
          className="rounded-xl border border-transparent bg-[#2192EB] px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-[#177FD1]"
        >
          刷新预览
        </button>
        <button
          type="button"
          onClick={downloadHtml}
          className="inline-flex items-center gap-1 rounded-xl border border-[var(--sk-border-strong)] bg-[var(--sk-surface)] px-3 py-1.5 text-xs font-bold transition-colors hover:bg-[#177FD1]/5"
        >
          <Download size={13} /> 下载 HTML
        </button>

        <div className="ml-auto flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 rounded-xl border border-[var(--sk-border-strong)] bg-[var(--sk-surface-2)] p-1">
            {VIEWPORTS.map((vp) => {
              const Icon = vp.icon
              const active = viewport === vp.id
              return (
                <button
                  key={vp.id}
                  type="button"
                  onClick={() => setViewport(vp.id)}
                  className={[
                    'inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold transition-colors',
                    active ? 'bg-[#2192EB] text-white' : 'text-[var(--sk-text-2)] hover:text-[var(--sk-text)]',
                  ].join(' ')}
                >
                  <Icon size={12} />
                  <span>{vp.label}</span>
                </button>
              )
            })}
          </div>
          <CopyButton text={code} />
        </div>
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
        <div className="flex flex-col">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-sm font-bold">实时预览（{currentVp.label}）</span>
            <span className="text-xs text-[var(--sk-text-3)]">iframe 沙箱运行</span>
          </div>
          <div className="flex h-[clamp(420px,62vh,760px)] w-full justify-center overflow-auto rounded-xl border border-[var(--sk-border-strong)] bg-[var(--sk-surface-2)] p-2">
            <iframe
              key={nonce}
              title="HTML 预览"
              sandbox="allow-scripts allow-modals"
              srcDoc={srcDoc}
              style={{
                width: currentVp.width,
                maxWidth: '100%',
                transition: 'width 200ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
              className="h-full rounded-lg border border-[var(--sk-border)] bg-white shadow-xs"
            />
          </div>
        </div>
      </div>

      <p className="text-xs text-[var(--sk-text-3)]">
        说明：预览在 sandbox iframe 中运行，仅允许脚本与弹窗；外部资源与表单提交被隔离，保证安全。
      </p>
    </div>
  )
}
