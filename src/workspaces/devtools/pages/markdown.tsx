import { useMemo, useRef, useState } from 'react'
import { Download, Printer } from 'lucide-react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { CopyButton } from '../../../shared/CopyButton'

const DEFAULT_MD = `# Markdown 预览

## 特性

- **GFM 支持**：表格、任务列表、删除线
- **实时渲染**：输入即预览，支持导出 Markdown / HTML / 打印 PDF

| 功能 | 状态 |
| --- | --- |
| 表格 | ✅ |
| 代码块 | ✅ |
| 独立 HTML 导出 | ✅ |

\`\`\`ts
function hello(name: string) {
  return \`你好，\${name}\`
}
\`\`\`

> 全部渲染在本地完成，内容不会上传。

[返回首页](/) · ~~删除线~~ · \`行内代码\`
`

function buildStandaloneHtml(bodyHtml: string): string {
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Markdown 导出文档</title>
<style>
  body { max-width: 820px; margin: 40px auto; padding: 0 24px; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #1d1d1f; line-height: 1.75; }
  h1, h2 { border-bottom: 1px solid #e5e7eb; padding-bottom: 0.3em; }
  pre { background: #1d1d1f; color: #f5f5f7; padding: 14px 16px; border-radius: 10px; overflow-x: auto; }
  code { background: #f3f6fb; padding: 2px 6px; border-radius: 5px; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 0.88em; }
  pre code { background: transparent; padding: 0; }
  blockquote { border-left: 3px solid #2192eb; background: #f5f9fd; margin: 16px 0; padding: 8px 14px; border-radius: 0 8px 8px 0; }
  table { width: 100%; border-collapse: collapse; margin: 14px 0; }
  th, td { border: 1px solid #d1d5db; padding: 7px 12px; text-align: left; }
  th { background: #f3f6fb; }
</style>
</head>
<body>${bodyHtml}</body>
</html>`
}

export default function MarkdownTool() {
  const [input, setInput] = useState(DEFAULT_MD)
  const previewRef = useRef<HTMLDivElement>(null)

  const wordCount = useMemo(() => input.replace(/\s+/g, '').length, [input])

  const exportMarkdown = () => {
    const url = URL.createObjectURL(new Blob([input], { type: 'text/markdown;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `document_${Date.now()}.md`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  const exportHtml = () => {
    if (!previewRef.current) return
    const html = buildStandaloneHtml(previewRef.current.innerHTML)
    const url = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `document_${Date.now()}.html`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  const printPdf = () => {
    if (!previewRef.current) return
    const html = buildStandaloneHtml(previewRef.current.innerHTML)
    const frame = document.createElement('iframe')
    frame.style.position = 'fixed'
    frame.style.right = '0'
    frame.style.bottom = '0'
    frame.style.width = '0'
    frame.style.height = '0'
    frame.style.border = '0'
    document.body.appendChild(frame)
    const doc = frame.contentDocument
    if (!doc || !frame.contentWindow) {
      frame.remove()
      return
    }
    doc.open()
    doc.write(html)
    doc.close()
    frame.contentWindow.focus()
    frame.contentWindow.print()
    setTimeout(() => frame.remove(), 1200)
  }

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <div>
        <div className="mb-2 flex items-center justify-between gap-2">
          <label className="text-sm font-bold" htmlFor="md-input">
            Markdown 源码
          </label>
          <div className="flex items-center gap-2">
            <span className="text-xs text-[var(--sk-text-3)]">约 {wordCount} 字符</span>
            <button
              type="button"
              onClick={() => setInput(DEFAULT_MD)}
              className="rounded-xl border border-[var(--sk-border-strong)] bg-[var(--sk-surface)] px-2.5 py-1 text-xs font-bold transition-colors hover:bg-[#177FD1]/5"
            >
              恢复示例
            </button>
          </div>
        </div>
        <textarea
          id="md-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          spellCheck={false}
          className="h-[clamp(420px,62vh,760px)] w-full resize-y rounded-xl border border-[var(--sk-border-strong)] p-3 font-mono text-sm leading-relaxed outline-none focus:border-[#2192EB]"
        />
      </div>
      <div>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-bold">渲染结果</span>
          <div className="flex flex-wrap items-center gap-1.5">
            <CopyButton text={input} label="复制 MD" className="px-2.5 py-1 text-xs" />
            <button
              type="button"
              onClick={exportMarkdown}
              className="inline-flex items-center gap-1 rounded-xl border border-[var(--sk-border-strong)] bg-[var(--sk-surface)] px-2.5 py-1 text-xs font-bold transition-colors hover:bg-[#177FD1]/5"
            >
              <Download size={12} /> 导出 .md
            </button>
            <button
              type="button"
              onClick={exportHtml}
              className="inline-flex items-center gap-1 rounded-xl border border-[var(--sk-border-strong)] bg-[var(--sk-surface)] px-2.5 py-1 text-xs font-bold transition-colors hover:bg-[#177FD1]/5"
            >
              <Download size={12} /> 导出 HTML
            </button>
            <button
              type="button"
              onClick={printPdf}
              className="inline-flex items-center gap-1 rounded-xl border border-transparent bg-[#2192EB] px-2.5 py-1 text-xs font-bold text-white transition-colors hover:bg-[#177FD1]"
            >
              <Printer size={12} /> 打印 / PDF
            </button>
          </div>
        </div>
        <div
          ref={previewRef}
          className="prose-sm h-[clamp(420px,62vh,760px)] max-w-none overflow-auto rounded-xl border border-[var(--sk-border-strong)] bg-[var(--sk-surface)] p-4 md-markdown"
        >
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{input}</ReactMarkdown>
        </div>
      </div>
    </div>
  )
}
