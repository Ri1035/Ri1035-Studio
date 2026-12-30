import { useEffect, useRef, useState } from 'react'
import { ImagePlus, X } from 'lucide-react'
import QRCode from 'qrcode'
import { HandoffMenu } from '../../../design-system/HandoffMenu'
import { dataUrlToFile, svgTextToFile } from '../../../shared/canvasToFile'

type ErrorLevel = 'L' | 'M' | 'Q' | 'H'

/** 在二维码 PNG 中心合成圆角保护框 + 自定义 Logo */
async function composeQrWithLogo(
  qrDataUrl: string,
  logoDataUrl: string,
  size: number,
  logoRatio: number,
  lightColor: string,
): Promise<string> {
  const loadImg = (src: string) =>
    new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image()
      img.onload = () => resolve(img)
      img.onerror = () => reject(new Error('加载 Logo 失败'))
      img.src = src
    })

  const [qrImg, logoImg] = await Promise.all([loadImg(qrDataUrl), loadImg(logoDataUrl)])
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) return qrDataUrl

  ctx.drawImage(qrImg, 0, 0, size, size)

  const boxSize = Math.round(size * logoRatio)
  const pad = Math.max(4, Math.round(boxSize * 0.14))
  const total = boxSize + pad * 2
  const x = Math.round((size - total) / 2)
  const y = Math.round((size - total) / 2)
  const r = Math.round(total * 0.22)

  ctx.save()
  ctx.beginPath()
  ctx.roundRect(x, y, total, total, r)
  ctx.fillStyle = lightColor
  ctx.fill()
  ctx.restore()

  ctx.save()
  ctx.beginPath()
  ctx.roundRect(x + pad, y + pad, boxSize, boxSize, Math.max(2, r - 3))
  ctx.clip()
  ctx.drawImage(logoImg, x + pad, y + pad, boxSize, boxSize)
  ctx.restore()

  return canvas.toDataURL('image/png')
}

export default function QrCodeTool() {
  const [text, setText] = useState('https://ri1035-studio.pages.dev')
  const [size, setSize] = useState(320)
  const [level, setLevel] = useState<ErrorLevel>('M')
  const [dark, setDark] = useState('#000000')
  const [light, setLight] = useState('#FFFFFF')
  const [logoUrl, setLogoUrl] = useState('')
  const [logoName, setLogoName] = useState('')
  const [logoRatio, setLogoRatio] = useState(0.22)
  const [dataUrl, setDataUrl] = useState('')
  const [svgMarkup, setSvgMarkup] = useState('')
  const [error, setError] = useState('')
  const logoInputRef = useRef<HTMLInputElement>(null)

  const effectiveLevel: ErrorLevel = logoUrl ? 'H' : level

  useEffect(() => {
    const trimmed = text.trim()
    if (!trimmed) return
    let cancelled = false

    const opts = {
      width: size,
      margin: 2,
      errorCorrectionLevel: effectiveLevel,
      color: { dark, light },
    }

    void Promise.all([
      QRCode.toDataURL(text, opts),
      QRCode.toString(text, { ...opts, type: 'svg' }),
    ])
      .then(async ([pngUrl, svgStr]) => {
        const finalPng = logoUrl
          ? await composeQrWithLogo(pngUrl, logoUrl, size, logoRatio, light)
          : pngUrl
        if (!cancelled) {
          setDataUrl(finalPng)
          setSvgMarkup(svgStr)
          setError('')
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : '二维码生成失败')
        }
      })

    return () => {
      cancelled = true
    }
  }, [text, size, effectiveLevel, dark, light, logoUrl, logoRatio])

  const hasText = Boolean(text.trim())
  const activeUrl = hasText ? dataUrl : ''
  const activeSvg = hasText && !logoUrl ? svgMarkup : ''
  const activeError = hasText ? error : ''

  const handleLogoPick = (file: File) => {
    const reader = new FileReader()
    reader.onload = () => {
      setLogoUrl(String(reader.result ?? ''))
      setLogoName(file.name)
    }
    reader.readAsDataURL(file)
  }

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <div className="space-y-4">
        <div>
          <label className="mb-2 block text-sm font-bold" htmlFor="qr-text">
            内容
          </label>
          <textarea
            id="qr-text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            spellCheck={false}
            placeholder="输入文本或网址…"
            className="h-28 w-full resize-y rounded-xl border border-[var(--sk-border-strong)] p-3 font-mono text-sm outline-none focus:border-[#2192EB]"
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="mb-2 block text-sm font-bold" htmlFor="qr-size">
              导出尺寸：{size}px
            </label>
            <input
              id="qr-size"
              type="range"
              min={128}
              max={1024}
              step={8}
              value={size}
              onChange={(e) => setSize(Number(e.target.value))}
              className="w-full accent-[#2192EB]"
            />
          </div>
          <div>
            <label className="mb-2 block text-sm font-bold" htmlFor="qr-level">
              纠错级别{logoUrl ? '（带 Logo 自动锁定 H）' : ''}
            </label>
            <select
              id="qr-level"
              value={effectiveLevel}
              disabled={Boolean(logoUrl)}
              onChange={(e) => setLevel(e.target.value as ErrorLevel)}
              className="w-full rounded-xl border border-[var(--sk-border-strong)] p-2 text-sm font-bold outline-none focus:border-[#2192EB] disabled:opacity-60"
            >
              <option value="L">L（约 7% 恢复）</option>
              <option value="M">M（约 15% 恢复）</option>
              <option value="Q">Q（约 25% 恢复）</option>
              <option value="H">H（约 30% 恢复）</option>
            </select>
          </div>
          <div>
            <label className="mb-2 block text-sm font-bold" htmlFor="qr-dark">
              前景色
            </label>
            <input
              id="qr-dark"
              type="color"
              value={dark}
              onChange={(e) => setDark(e.target.value)}
              className="h-10 w-full cursor-pointer rounded-xl border border-[var(--sk-border-strong)] p-1"
            />
          </div>
          <div>
            <label className="mb-2 block text-sm font-bold" htmlFor="qr-light">
              背景色
            </label>
            <input
              id="qr-light"
              type="color"
              value={light}
              onChange={(e) => setLight(e.target.value)}
              className="h-10 w-full cursor-pointer rounded-xl border border-[var(--sk-border-strong)] p-1"
            />
          </div>
        </div>

        {/* 中心 Logo 嵌入 */}
        <div className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface-2)] p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-[var(--sk-text-2)]">中心品牌 Logo（可选）</span>
            <input
              ref={logoInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) handleLogoPick(f)
                e.target.value = ''
              }}
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => logoInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--sk-border-strong)] bg-[var(--sk-surface)] px-3 py-1.5 text-xs font-bold hover:bg-[#177FD1]/5"
              >
                <ImagePlus size={13} />
                {logoUrl ? '更换 Logo' : '嵌入 Logo'}
              </button>
              {logoUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setLogoUrl('')
                    setLogoName('')
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border border-[var(--sk-border-strong)] bg-[var(--sk-surface)] px-2.5 py-1.5 text-xs font-bold text-[var(--sk-text-2)] hover:bg-[#177FD1]/5"
                >
                  <X size={12} /> 移除
                </button>
              )}
            </div>
          </div>
          {logoUrl && (
            <div className="flex items-center gap-3">
              <img src={logoUrl} alt="Logo" className="h-9 w-9 rounded-lg border border-[var(--sk-border)] object-cover" />
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between text-xs text-[var(--sk-text-3)]">
                  <span className="truncate">{logoName || '自定义 Logo'}</span>
                  <span>占比 {Math.round(logoRatio * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.14}
                  max={0.28}
                  step={0.01}
                  value={logoRatio}
                  onChange={(e) => setLogoRatio(Number(e.target.value))}
                  className="w-full accent-[#2192EB]"
                />
              </div>
            </div>
          )}
        </div>

        {activeError && <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-bold text-red-600">{activeError}</div>}
      </div>

      <div className="flex flex-col">
        <div className="flex min-h-[clamp(300px,46vh,520px)] flex-1 items-center justify-center rounded-xl border border-[var(--sk-border-strong)] bg-[var(--sk-surface)] p-6">
          {activeUrl ? (
            <img src={activeUrl} alt="二维码预览" className="max-h-80 max-w-full rounded-lg shadow-xs" style={{ width: Math.min(size, 320) }} />
          ) : (
            <p className="text-sm text-[var(--sk-text-3)]">输入内容后自动生成</p>
          )}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              if (!activeUrl) return
              const a = document.createElement('a')
              a.href = activeUrl
              a.download = `qrcode_${Date.now()}.png`
              a.click()
            }}
            disabled={!activeUrl}
            className="flex-1 rounded-xl border border-transparent bg-[#2192EB] px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-[#177FD1] disabled:cursor-not-allowed disabled:opacity-40"
          >
            下载 PNG
          </button>
          <button
            type="button"
            onClick={() => {
              if (!activeSvg) return
              const url = URL.createObjectURL(new Blob([activeSvg], { type: 'image/svg+xml' }))
              const a = document.createElement('a')
              a.href = url
              a.download = `qrcode_${Date.now()}.svg`
              a.click()
              setTimeout(() => URL.revokeObjectURL(url), 1000)
            }}
            disabled={!activeSvg}
            title={logoUrl ? '纯矢量 SVG 仅在未嵌入位图 Logo 时导出' : '导出无限放大不失真的纯矢量 SVG'}
            className="rounded-xl border border-[var(--sk-border-strong)] bg-[var(--sk-surface)] px-3.5 py-2 text-sm font-bold transition-colors hover:bg-[#177FD1]/5 disabled:cursor-not-allowed disabled:opacity-40"
          >
            下载 SVG
          </button>
          <HandoffMenu
            kind={activeSvg ? 'svg' : 'raster'}
            size="sm"
            placement="up"
            sourceLabel="开发工具 · 二维码"
            disabled={!activeUrl}
            getFiles={() => {
              if (activeSvg) return [svgTextToFile(activeSvg, `qrcode_${Date.now()}.svg`)]
              return activeUrl ? [dataUrlToFile(activeUrl, `qrcode_${Date.now()}.png`)] : []
            }}
          />
        </div>
      </div>
    </div>
  )
}
