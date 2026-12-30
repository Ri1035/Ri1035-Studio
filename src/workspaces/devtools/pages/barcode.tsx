import { useMemo, useState } from 'react'
import JsBarcode from 'jsbarcode'
import { HandoffMenu } from '../../../design-system/HandoffMenu'
import { dataUrlToFile, svgTextToFile } from '../../../shared/canvasToFile'

const FORMATS = [
  ['CODE128', 'CODE128'],
  ['EAN13', 'EAN-13'],
  ['EAN8', 'EAN-8'],
  ['UPC', 'UPC-A'],
  ['ITF14', 'ITF-14'],
  ['CODE39', 'CODE39'],
  ['CODE93', 'CODE93'],
  ['Codabar', 'Codabar'],
] as const

export default function BarcodeTool() {
  const [text, setText] = useState('6901234567892')
  const [format, setFormat] = useState<string>('CODE128')
  const [width, setWidth] = useState(2)
  const [height, setHeight] = useState(80)
  const [lineColor, setLineColor] = useState('#000000')
  const [bgColor, setBgColor] = useState('#FFFFFF')

  const { dataUrl, svgMarkup, error } = useMemo(() => {
    if (!text.trim()) return { dataUrl: '', svgMarkup: '', error: '' }
    try {
      const opts = {
        format,
        width,
        height,
        displayValue: true,
        fontSize: 16,
        margin: 10,
        background: bgColor,
        lineColor,
      }
      const canvas = document.createElement('canvas')
      JsBarcode(canvas, text, opts)

      const svgEl = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
      JsBarcode(svgEl, text, opts)
      const svgStr = new XMLSerializer().serializeToString(svgEl)

      return { dataUrl: canvas.toDataURL('image/png'), svgMarkup: svgStr, error: '' }
    } catch (err: unknown) {
      return {
        dataUrl: '',
        svgMarkup: '',
        error: err instanceof Error ? err.message : '条形码生成失败（请检查内容与所选格式是否匹配）',
      }
    }
  }, [text, format, width, height, lineColor, bgColor])

  const downloadPng = () => {
    if (!dataUrl) return
    const a = document.createElement('a')
    a.href = dataUrl
    a.download = `barcode_${Date.now()}.png`
    a.click()
  }

  const downloadSvg = () => {
    if (!svgMarkup) return
    const url = URL.createObjectURL(new Blob([svgMarkup], { type: 'image/svg+xml' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `barcode_${Date.now()}.svg`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <div className="space-y-4">
        <div>
          <label className="mb-2 block text-sm font-bold" htmlFor="bc-text">
            内容
          </label>
          <input
            id="bc-text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            spellCheck={false}
            placeholder="输入要编码的文本或数字…"
            className="w-full rounded-xl border border-[var(--sk-border-strong)] p-3 font-mono text-sm outline-none focus:border-[#2192EB]"
          />
        </div>

        <div>
          <label className="mb-2 block text-sm font-bold" htmlFor="bc-format">
            格式
          </label>
          <select
            id="bc-format"
            value={format}
            onChange={(e) => setFormat(e.target.value)}
            className="w-full rounded-xl border border-[var(--sk-border-strong)] p-2 text-sm font-bold outline-none focus:border-[#2192EB]"
          >
            {FORMATS.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="mb-2 block text-sm font-bold" htmlFor="bc-width">
              线条宽度：{width}px
            </label>
            <input
              id="bc-width"
              type="range"
              min={1}
              max={4}
              step={0.1}
              value={width}
              onChange={(e) => setWidth(Number(e.target.value))}
              className="w-full accent-[#2192EB]"
            />
          </div>
          <div>
            <label className="mb-2 block text-sm font-bold" htmlFor="bc-height">
              高度：{height}px
            </label>
            <input
              id="bc-height"
              type="range"
              min={30}
              max={200}
              value={height}
              onChange={(e) => setHeight(Number(e.target.value))}
              className="w-full accent-[#2192EB]"
            />
          </div>
          <div>
            <label className="mb-2 block text-sm font-bold" htmlFor="bc-fg">
              条码颜色
            </label>
            <input
              id="bc-fg"
              type="color"
              value={lineColor}
              onChange={(e) => setLineColor(e.target.value)}
              className="h-10 w-full cursor-pointer rounded-xl border border-[var(--sk-border-strong)] p-1"
            />
          </div>
          <div>
            <label className="mb-2 block text-sm font-bold" htmlFor="bc-bg">
              背景色
            </label>
            <input
              id="bc-bg"
              type="color"
              value={bgColor}
              onChange={(e) => setBgColor(e.target.value)}
              className="h-10 w-full cursor-pointer rounded-xl border border-[var(--sk-border-strong)] p-1"
            />
          </div>
        </div>

        <div className="rounded-xl border border-dashed border-[var(--sk-border-strong)] p-3 text-xs text-[var(--sk-text-3)]">
          <p className="font-bold">格式提示</p>
          <p className="mt-1">EAN-13 / EAN-8 / UPC-A / ITF-14 仅支持纯数字且位数有严格限制（EAN-13 需 12-13 位），CODE128 / CODE39 / CODE93 支持字母与符号。</p>
        </div>

        {error && <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-bold text-red-600">{error}</div>}
      </div>

      <div className="flex flex-col">
        <div className="flex min-h-[clamp(260px,42vh,460px)] flex-1 items-center justify-center overflow-auto rounded-xl border border-[var(--sk-border-strong)] bg-[var(--sk-surface)] p-6">
          {dataUrl ? (
            <img src={dataUrl} alt="条形码预览" className="max-w-full" />
          ) : (
            <p className="text-sm text-[var(--sk-text-3)]">输入内容后自动生成</p>
          )}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={downloadPng}
            disabled={!dataUrl}
            className="flex-1 rounded-xl border border-transparent bg-[#2192EB] px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-[#177FD1] disabled:cursor-not-allowed disabled:opacity-40"
          >
            下载 PNG
          </button>
          <button
            type="button"
            onClick={downloadSvg}
            disabled={!svgMarkup}
            className="rounded-xl border border-[var(--sk-border-strong)] bg-[var(--sk-surface)] px-3.5 py-2 text-sm font-bold transition-colors hover:bg-[#177FD1]/5 disabled:cursor-not-allowed disabled:opacity-40"
          >
            下载 SVG
          </button>
          <HandoffMenu
            kind={svgMarkup ? 'svg' : 'raster'}
            size="sm"
            placement="up"
            sourceLabel="开发工具 · 条形码"
            disabled={!dataUrl}
            getFiles={() => {
              if (svgMarkup) return [svgTextToFile(svgMarkup, `barcode_${Date.now()}.svg`)]
              return dataUrl ? [dataUrlToFile(dataUrl, `barcode_${Date.now()}.png`)] : []
            }}
          />
        </div>
      </div>
    </div>
  )
}
