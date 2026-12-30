import { useCallback, useEffect, useRef, useState } from 'react'
import { Download, FileImage, Play, RefreshCw, Send, Upload } from 'lucide-react'
import {
  canvasToBlob,
  downloadBlob,
  downsampleCanvas,
  fmtBytes,
  hasDrawable,
  loadImageEl,
  parseSvgMeta,
  rasterizeViaCanvas,
  readSvgFile,
  revokeUrl,
  stripExt,
} from '../../engines/vector/svgUtils'
import type { ProgressState, StatEntry, VectorSubTab } from '../../engines/vector/types'
import { loadVendorEngine, renderWithResvg } from '../../engines/vector/vendorLoader'

interface Props {
  incomingFile: File | null
  onConsumedIncoming: () => void
  onSendToTab: (tab: VectorSubTab, file: File) => void
  onNotice: (msg: string, kind?: 'err' | 'info') => void
}

export function V2rPanel({ incomingFile, onConsumedIncoming, onSendToTab, onNotice }: Props) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [svgText, setSvgText] = useState('')
  const [svgUrl, setSvgUrl] = useState('')
  const [outUrl, setOutUrl] = useState('')
  const [outBlob, setOutBlob] = useState<Blob | null>(null)
  const [ext, setExt] = useState('png')
  const [dims, setDims] = useState({ w: 0, h: 0 })

  const [scale, setScale] = useState(2)
  const [format, setFormat] = useState<'image/png' | 'image/webp' | 'image/jpeg'>('image/png')
  const [quality, setQuality] = useState(92)
  const [engine, setEngine] = useState<'resvg' | 'canvas'>('resvg')
  const [ss, setSs] = useState(0)
  const [bg, setBg] = useState<'transparent' | '#FFFFFF' | '#000000' | 'custom'>('transparent')
  const [bgColor, setBgColor] = useState('#FFFFFF')

  const [busy, setBusy] = useState(false)
  const [prog, setProg] = useState<ProgressState>({ active: false, pct: 0, label: '', state: 'idle' })
  const [stats, setStats] = useState<StatEntry[]>([])

  useEffect(() => {
    loadVendorEngine('resvg').catch(() => {})
  }, [])

  useEffect(() => {
    return () => {
      revokeUrl(svgUrl)
      revokeUrl(outUrl)
    }
  }, [svgUrl, outUrl])

  const loadFile = useCallback(
    async (f: File) => {
      try {
        const text = await readSvgFile(f)
        if (!/<svg[\s>]/i.test(text)) throw new Error('这不是一个有效的 SVG 文件')
        if (!hasDrawable(text)) throw new Error('这个 SVG 里没有任何可绘制内容')
        const meta = parseSvgMeta(text)
        setSvgText(text)
        setFile(f)
        setDims(meta)
        setSvgUrl((prev) => {
          revokeUrl(prev)
          return URL.createObjectURL(new Blob([text], { type: 'image/svg+xml' }))
        })
        setOutUrl((prev) => {
          revokeUrl(prev)
          return ''
        })
        setOutBlob(null)
        setStats([])
        setProg({ active: false, pct: 0, label: '', state: 'idle' })
      } catch (err) {
        onNotice(err instanceof Error ? err.message : String(err), 'err')
      }
    },
    [onNotice],
  )

  useEffect(() => {
    if (!incomingFile) return
    const f = incomingFile
    const timer = setTimeout(() => {
      void loadFile(f)
      onConsumedIncoming()
    }, 0)
    return () => clearTimeout(timer)
  }, [incomingFile, loadFile, onConsumedIncoming])

  const runRasterize = async () => {
    if (!svgText) return
    setBusy(true)
    setProg({ active: true, pct: 18, label: '准备渲染', state: 'running' })
    const t0 = performance.now()
    try {
      const w = Math.max(1, Math.round(dims.w * scale))
      const h = Math.max(1, Math.round(dims.h * scale))
      const effBg = bg === 'custom' ? bgColor : bg
      const MAX_RENDER_PX = 16 * 1024 * 1024
      let ssW = w
      let ssH = h
      if (ss > 1 && w * h * ss * ss <= MAX_RENDER_PX) {
        ssW = w * ss
        ssH = h * ss
      }

      let blob: Blob | null = null
      let canvas: HTMLCanvasElement | null = null

      if (engine === 'resvg') {
        setProg({ active: true, pct: 48, label: 'resvg 渲染中', state: 'running' })
        try {
          const res = await renderWithResvg(svgText, ssW, effBg)
          if (format === 'image/png' && ssW === w) {
            blob = new Blob([new Uint8Array(res.png)], { type: 'image/png' })
          } else {
            const pngUrl = URL.createObjectURL(new Blob([new Uint8Array(res.png)], { type: 'image/png' }))
            try {
              const img = await loadImageEl(pngUrl)
              const c = document.createElement('canvas')
              c.width = ssW
              c.height = ssH
              const ctx = c.getContext('2d')!
              if (effBg && effBg !== 'transparent') {
                ctx.fillStyle = effBg
                ctx.fillRect(0, 0, ssW, ssH)
              } else if (format === 'image/jpeg') {
                ctx.fillStyle = '#FFFFFF'
                ctx.fillRect(0, 0, ssW, ssH)
              }
              ctx.imageSmoothingQuality = 'high'
              ctx.drawImage(img, 0, 0, ssW, ssH)
              canvas = downsampleCanvas(c, w, h)
            } finally {
              URL.revokeObjectURL(pngUrl)
            }
          }
        } catch (err) {
          console.warn('resvg 失败，回退浏览器渲染', err)
        }
      }

      if (!blob && !canvas) {
        setProg({ active: true, pct: 62, label: '浏览器原生渲染', state: 'running' })
        const c = await rasterizeViaCanvas(svgUrl, ssW, ssH, effBg, format)
        canvas = downsampleCanvas(c, w, h)
      }
      if (!blob && canvas) {
        setProg({ active: true, pct: 88, label: '编码输出', state: 'running' })
        blob = await canvasToBlob(canvas, format, quality / 100)
      }
      if (!blob) throw new Error('浏览器不支持该输出格式')

      const ms = performance.now() - t0
      const nextExt = format === 'image/png' ? 'png' : format === 'image/webp' ? 'webp' : 'jpg'
      setOutBlob(blob)
      setExt(nextExt)
      setOutUrl((prev) => {
        revokeUrl(prev)
        return URL.createObjectURL(blob!)
      })
      setStats([
        { label: '输出尺寸', value: `${w} × ${h}` },
        { label: '输出体积', value: fmtBytes(blob.size) },
        { label: '渲染引擎', value: engine === 'resvg' ? 'resvg' : 'canvas' },
        { label: '耗时', value: ms.toFixed(0), unit: 'ms' },
      ])
      setProg({ active: false, pct: 100, label: `完成 · ${ms.toFixed(0)}ms`, state: 'done' })
    } catch (err) {
      setProg({ active: false, pct: 0, label: '渲染失败', state: 'error' })
      onNotice(`渲染失败：${err instanceof Error ? err.message : String(err)}`, 'err')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <input
        ref={fileRef}
        type="file"
        accept=".svg,.svgz,image/svg+xml"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) void loadFile(f)
        }}
      />

      <section className="sk-stage">
        <div className="sk-stage-head">
          <div className="sk-stage-title-wrap">
            <span className="sk-stage-title">矢量 → 位图</span>
            <span className="sk-stage-hint">
              {file ? `${file.name} · ${dims.w} × ${dims.h}` : 'resvg 高精度抗锯齿光栅化'}
            </span>
          </div>
          <div className="sk-btn-row">
            {file && (
              <button type="button" className="sk-btn sk-btn-ghost" onClick={() => fileRef.current?.click()}>
                <RefreshCw size={13} /> 换图
              </button>
            )}
            <button type="button" className="sk-btn sk-btn-primary" disabled={!file || busy} onClick={() => void runRasterize()}>
              <Play size={13} /> {busy ? '渲染中…' : '生成位图'}
            </button>
            {outBlob && file && (
              <>
                <button
                  type="button"
                  className="sk-btn sk-btn-ghost"
                  onClick={() => downloadBlob(outBlob, `${stripExt(file.name)}.${ext}`)}
                >
                  <Download size={13} /> 下载位图
                </button>
                <button
                  type="button"
                  className="sk-btn sk-btn-subtle"
                  onClick={() => onSendToTab('icon', new File([outBlob], `${stripExt(file.name)}.${ext}`, { type: outBlob.type }))}
                >
                  <Send size={13} /> 做图标
                </button>
              </>
            )}
          </div>
        </div>

        {prog.active && (
          <div className="sk-progress-wrap">
            <div className="sk-progress-track">
              <div className="sk-progress-fill" style={{ width: `${prog.pct}%` }} />
            </div>
            <span>{prog.label}</span>
          </div>
        )}

        <div className="sk-stage-body">
          {!file ? (
            <div className="sk-empty-drop" onClick={() => fileRef.current?.click()}>
              <div className="sk-empty-icon">
                <FileImage size={24} />
              </div>
              <div className="sk-empty-title">点击选择或拖拽 SVG / SVGZ 到此处</div>
              <div className="sk-empty-sub">支持 1×–8× 倍率与 2×/4× 超采样抗锯齿，跨设备渲染效果一致</div>
              <div className="sk-empty-actions">
                <button type="button" className="sk-btn sk-btn-primary" onClick={(e) => { e.stopPropagation(); fileRef.current?.click() }}>
                  <Upload size={13} /> 选择 SVG
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="sk-pane">
                <div className="sk-pane-head">
                  <span>SVG 源</span>
                  <span>
                    {dims.w} × {dims.h}
                  </span>
                </div>
                <div className="sk-canvas-viewport sk-checker">
                  <img className="sk-canvas-img" src={svgUrl} alt="SVG 源" />
                </div>
              </div>
              <div className="sk-pane">
                <div className="sk-pane-head">
                  <span>位图结果</span>
                  <span>{outBlob ? fmtBytes(outBlob.size) : '点击「生成位图」'}</span>
                </div>
                <div className="sk-canvas-viewport sk-checker">
                  {outUrl ? (
                    <img className="sk-canvas-img" src={outUrl} alt="输出位图" />
                  ) : (
                    <span style={{ color: 'var(--sk-text-3)', fontSize: 12.5 }}>等待渲染输出</span>
                  )}
                </div>
              </div>
            </>
          )}
        </div>

        {stats.length > 0 && (
          <div className="sk-stats-bar">
            {stats.map((s) => (
              <span key={s.label} className="sk-stat-item">
                {s.label} <b>{s.value}</b>
                {s.unit || ''}
              </span>
            ))}
          </div>
        )}
      </section>

      <aside className="sk-inspector">
        <div className="sk-inspector-tabs">
          <button type="button" className="sk-inspector-tab is-active">
            渲染与导出参数
          </button>
        </div>
        <div className="sk-inspector-scroll">
          <div className="sk-section">
            <div className="sk-section-head"><span>输出倍率</span></div>
            <div className="sk-seg is-block">
              {[1, 2, 3, 4, 8].map((n) => (
                <button
                  key={n}
                  type="button"
                  className={`sk-seg-btn${scale === n ? ' is-active' : ''}`}
                  onClick={() => setScale(n)}
                >
                  {n}×
                </button>
              ))}
            </div>
            {dims.w > 0 && (
              <div style={{ fontSize: 11.5, color: 'var(--sk-text-3)' }}>
                预计输出：{Math.round(dims.w * scale)} × {Math.round(dims.h * scale)} px
              </div>
            )}
          </div>

          <div className="sk-section">
            <div className="sk-field">
              <span className="sk-field-label">输出格式</span>
              <select className="sk-select" value={format} onChange={(e) => setFormat(e.target.value as typeof format)}>
                <option value="image/png">PNG（无损透明）</option>
                <option value="image/webp">WebP（高压缩透明）</option>
                <option value="image/jpeg">JPEG（不透明白底）</option>
              </select>
            </div>
            <div className="sk-field" style={{ opacity: format === 'image/png' ? 0.45 : 1 }}>
              <div className="sk-field-row">
                <span className="sk-field-label">编码质量</span>
                <span className="sk-field-val">{quality}%</span>
              </div>
              <input
                type="range"
                className="sk-range"
                min={50}
                max={100}
                value={quality}
                disabled={format === 'image/png'}
                onChange={(e) => setQuality(Number(e.target.value))}
              />
            </div>
          </div>

          <div className="sk-section">
            <div className="sk-field">
              <span className="sk-field-label">渲染引擎</span>
              <select className="sk-select" value={engine} onChange={(e) => setEngine(e.target.value as typeof engine)}>
                <option value="resvg">resvg WASM（高精度推荐）</option>
                <option value="canvas">浏览器原生 Canvas</option>
              </select>
            </div>
            <div className="sk-field">
              <span className="sk-field-label">超采样抗锯齿</span>
              <select className="sk-select" value={ss} onChange={(e) => setSs(Number(e.target.value))}>
                <option value={0}>关闭（最快）</option>
                <option value={2}>2× 超采样</option>
                <option value={4}>4× 超采样（极锐利）</option>
              </select>
            </div>
            <div className="sk-field">
              <span className="sk-field-label">背景填充</span>
              <select className="sk-select" value={bg} onChange={(e) => setBg(e.target.value as typeof bg)}>
                <option value="transparent">透明</option>
                <option value="#FFFFFF">纯白</option>
                <option value="#000000">纯黑</option>
                <option value="custom">自定义颜色</option>
              </select>
            </div>
            {bg === 'custom' && (
              <div className="sk-field-row">
                <span className="sk-field-label">背景色</span>
                <input type="color" value={bgColor} onChange={(e) => setBgColor(e.target.value)} />
              </div>
            )}
          </div>
        </div>
      </aside>
    </>
  )
}
