import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronDown, Download, Eye, Play, RefreshCw, Scissors, Send, Upload } from 'lucide-react'
import { isAiModelCached, removeBackgroundAi } from '../../engines/ai/ai-matte.js'
import {
  detectBackgroundColor,
  opaqueRatio,
  protectInteriorFromMatte,
  removeSolidBackground,
} from '../../engines/vector/core/matte.js'
import {
  canvasToBlob,
  downloadBlob,
  fmtBytes,
  hexToRgb,
  imageDataToCanvas,
  loadRasterFile,
  makeDemoCanvas,
  revokeUrl,
  rgbToHex,
  stripExt,
  supportsFormat,
  yieldFrame,
} from '../../engines/vector/svgUtils'
import type { MatteOpts, ProgressState, StatEntry, VectorSubTab } from '../../engines/vector/types'

interface Props {
  incomingFile: File | null
  onConsumedIncoming: () => void
  onSendToTab: (tab: VectorSubTab, file: File) => void
  onSendToStudio: (dest: 'photo' | 'eraser' | 'collage', file: File) => void
  onNotice: (msg: string, kind?: 'err' | 'info') => void
}

const DEFAULT_MATTE: MatteOpts = {
  engine: 'solid',
  keyMode: 'auto',
  keyHex: '#FFFFFF',
  tolerance: 28,
  softness: 16,
  erode: 1,
  feather: 0,
  despill: 70,
  despeckle: 12,
  keepInner: true,
  format: 'image/png',
  bg: 'transparent',
  bgColor: '#FFFFFF',
}

export function MattePanel({
  incomingFile,
  onConsumedIncoming,
  onSendToTab,
  onSendToStudio,
  onNotice,
}: Props) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [imageData, setImageData] = useState<ImageData | null>(null)
  const [dims, setDims] = useState({ w: 0, h: 0 })
  const [srcUrl, setSrcUrl] = useState('')
  const [outUrl, setOutUrl] = useState('')
  const [outBlob, setOutBlob] = useState<Blob | null>(null)
  const [outExt, setOutExt] = useState('png')
  const [detectedHex, setDetectedHex] = useState('#FFFFFF')
  const [hintLabel, setHintLabel] = useState('等待处理')
  const [singleView, setSingleView] = useState(false)
  const [sendMenuOpen, setSendMenuOpen] = useState(false)
  const [aiCached, setAiCached] = useState<boolean | null>(null)

  const [opts, setOpts] = useState<MatteOpts>(DEFAULT_MATTE)
  const [busy, setBusy] = useState(false)
  const [prog, setProg] = useState<ProgressState>({ active: false, pct: 0, label: '', state: 'idle' })
  const [stats, setStats] = useState<StatEntry[]>([])

  useEffect(() => {
    return () => {
      revokeUrl(srcUrl)
      revokeUrl(outUrl)
    }
  }, [srcUrl, outUrl])

  const refreshAiBadge = useCallback(async () => {
    try {
      setAiCached(await isAiModelCached())
    } catch {
      setAiCached(false)
    }
  }, [])

  useEffect(() => {
    if (opts.engine !== 'ai') return
    let active = true
    void isAiModelCached()
      .then((c) => {
        if (active) setAiCached(c)
      })
      .catch(() => {
        if (active) setAiCached(false)
      })
    return () => {
      active = false
    }
  }, [opts.engine])

  const loadFile = useCallback(
    async (f: File) => {
      try {
        const res = await loadRasterFile(f)
        setFile(f)
        setImageData(res.imageData)
        setDims({ w: res.w, h: res.h })
        const det = detectBackgroundColor(res.imageData)
        const hex = rgbToHex(det).toUpperCase()
        setDetectedHex(hex)
        const pngBlob = await canvasToBlob(imageDataToCanvas(res.imageData), 'image/png')
        setSrcUrl((prev) => {
          revokeUrl(prev)
          return URL.createObjectURL(pngBlob || f)
        })
        setOutUrl((prev) => {
          revokeUrl(prev)
          return ''
        })
        setOutBlob(null)
        setHintLabel('等待处理')
        setStats([])
      } catch (err) {
        onNotice(`图片读取失败：${err instanceof Error ? err.message : String(err)}`, 'err')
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

  const runMatte = async () => {
    if (!imageData) return
    setBusy(true)
    const t0 = performance.now()
    setProg({
      active: true,
      pct: 12,
      label: opts.engine === 'ai' ? '准备本地 AI 抠图引擎' : '分析背景色',
      state: 'running',
    })
    try {
      await yieldFrame()
      let resultData: ImageData
      let label = ''

      if (opts.engine === 'ai') {
        const aiRes = await removeBackgroundAi(imageData, {
          onProgress: (pct, lbl) =>
            setProg({ active: true, pct: Math.min(78, Math.max(10, pct)), label: lbl, state: 'running' }),
        })
        resultData = aiRes.imageData
        label = `IS-Net 复杂抠图（${aiRes.fromCache ? '本地缓存' : 'R2 首次加载'}）`
        void refreshAiBadge()
      } else {
        setProg({ active: true, pct: 40, label: '生成透明蒙版', state: 'running' })
        await yieldFrame()
        const res = removeSolidBackground(imageData, {
          key: opts.keyMode === 'pick' ? hexToRgb(opts.keyHex) : detectBackgroundColor(imageData),
          tolerance: opts.tolerance,
          softness: opts.softness,
          erode: opts.erode,
          feather: opts.feather,
          despill: opts.despill / 100,
          despeckle: opts.despeckle,
        })
        if (opts.keepInner) {
          const band = Math.max(3, opts.erode + opts.feather + 2)
          protectInteriorFromMatte(imageData.data, res.imageData.data, dims.w, dims.h, band)
        }
        resultData = res.imageData
        const detHex = rgbToHex(res.key).toUpperCase()
        setDetectedHex(detHex)
        label = `纯色去底 ${detHex}`
      }

      const ratio = opaqueRatio(resultData)
      setProg({ active: true, pct: 84, label: '合成输出', state: 'running' })
      await yieldFrame()

      const outCanvas = document.createElement('canvas')
      outCanvas.width = dims.w
      outCanvas.height = dims.h
      const ctx = outCanvas.getContext('2d')!
      if (opts.bg === 'checker') {
        ctx.drawImage(imageDataToCanvas(imageData), 0, 0)
      } else if (opts.bg !== 'transparent') {
        ctx.fillStyle = opts.bg === 'custom' ? opts.bgColor : opts.bg
        ctx.fillRect(0, 0, dims.w, dims.h)
      }
      ctx.drawImage(imageDataToCanvas(resultData), 0, 0)

      let mime: string = opts.format
      if (!supportsFormat(mime)) mime = 'image/png'
      const ext = mime === 'image/webp' ? 'webp' : 'png'
      const blob =
        (await canvasToBlob(outCanvas, mime, 0.95)) || (await canvasToBlob(outCanvas, 'image/png'))
      if (!blob) throw new Error('图片编码失败')

      const ms = performance.now() - t0
      setOutBlob(blob)
      setOutExt(ext)
      setOutUrl((prev) => {
        revokeUrl(prev)
        return URL.createObjectURL(blob)
      })
      setHintLabel(label)
      setStats([
        { label: '输出体积', value: fmtBytes(blob.size) },
        { label: '尺寸', value: `${dims.w}×${dims.h}` },
        { label: '主体占比', value: String(Math.round(ratio * 100)), unit: '%' },
        { label: '耗时', value: String(Math.round(ms)), unit: 'ms' },
      ])
      setProg({ active: false, pct: 100, label: `完成 · ${Math.round(ms)}ms`, state: 'done' })
    } catch (err) {
      setProg({ active: false, pct: 0, label: '去背景失败', state: 'error' })
      onNotice(`去背景失败：${err instanceof Error ? err.message : String(err)}`, 'err')
    } finally {
      setBusy(false)
    }
  }

  const loadDemo = async () => {
    const blob = await canvasToBlob(makeDemoCanvas('color'), 'image/png')
    if (blob) await loadFile(new File([blob], 'demo-product.png', { type: 'image/png' }))
  }

  const makeOutFile = () => {
    if (!outBlob) return null
    const base = file ? stripExt(file.name) : 'matte'
    return new File([outBlob], `${base}-nobg.${outExt}`, { type: outBlob.type || 'image/png' })
  }

  return (
    <>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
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
            <span className="sk-stage-title">去背景</span>
            <span className="sk-stage-hint">{file ? `${file.name} · ${hintLabel}` : '纯色保护去底 · 按需 IS-Net 复杂抠图'}</span>
          </div>
          <div className="sk-btn-row">
            {file && (
              <>
                <button type="button" className="sk-btn sk-btn-ghost" onClick={() => fileRef.current?.click()}>
                  <RefreshCw size={13} /> 换图
                </button>
                <button type="button" className="sk-btn sk-btn-subtle" onClick={() => setSingleView((v) => !v)}>
                  <Eye size={13} /> {singleView ? '看原图' : '只看结果'}
                </button>
              </>
            )}
            <button type="button" className="sk-btn sk-btn-primary" disabled={!file || busy} onClick={() => void runMatte()}>
              <Play size={13} /> {busy ? (opts.engine === 'ai' ? 'AI 抠图中…' : '处理中…') : '开始去背景'}
            </button>
            {outBlob && (
              <>
                <button
                  type="button"
                  className="sk-btn sk-btn-ghost"
                  onClick={() => downloadBlob(outBlob, `${file ? stripExt(file.name) : 'image'}-nobg.${outExt}`)}
                >
                  <Download size={13} /> 下载图片
                </button>
                <div className="sk-dropdown-wrap">
                  <button
                    type="button"
                    className="sk-btn sk-btn-subtle"
                    onClick={() => setSendMenuOpen((v) => !v)}
                  >
                    <Send size={13} /> 流转 <ChevronDown size={12} />
                  </button>
                  {sendMenuOpen && (
                    <div className="sk-dropdown-menu" onMouseLeave={() => setSendMenuOpen(false)}>
                      <button
                        type="button"
                        className="sk-dropdown-item"
                        onClick={() => {
                          setSendMenuOpen(false)
                          const f = makeOutFile()
                          if (f) onSendToTab('r2v', f)
                        }}
                      >
                        发往 位图→矢量
                      </button>
                      <button
                        type="button"
                        className="sk-dropdown-item"
                        onClick={() => {
                          setSendMenuOpen(false)
                          const f = makeOutFile()
                          if (f) onSendToTab('icon', f)
                        }}
                      >
                        发往 图标生成
                      </button>
                      <button
                        type="button"
                        className="sk-dropdown-item"
                        onClick={() => {
                          setSendMenuOpen(false)
                          const f = makeOutFile()
                          if (f) onSendToStudio('eraser', f)
                        }}
                      >
                        发往 框选消除
                      </button>
                      <button
                        type="button"
                        className="sk-dropdown-item"
                        onClick={() => {
                          setSendMenuOpen(false)
                          const f = makeOutFile()
                          if (f) onSendToStudio('photo', f)
                        }}
                      >
                        发往 图片工坊
                      </button>
                      <button
                        type="button"
                        className="sk-dropdown-item"
                        onClick={() => {
                          setSendMenuOpen(false)
                          const f = makeOutFile()
                          if (f) onSendToStudio('collage', f)
                        }}
                      >
                        发往 拼图工坊
                      </button>
                    </div>
                  )}
                </div>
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
                <Scissors size={24} />
              </div>
              <div className="sk-empty-title">点击选择或拖拽图片到此处去除背景</div>
              <div className="sk-empty-sub">支持纯色快速去底（四边连通保护主体内部白色）与按需 R2 本地 IS-Net 复杂背景抠图</div>
              <div className="sk-empty-actions">
                <button type="button" className="sk-btn sk-btn-primary" onClick={(e) => { e.stopPropagation(); fileRef.current?.click() }}>
                  <Upload size={13} /> 选择图片
                </button>
                <button type="button" className="sk-btn sk-btn-ghost" onClick={(e) => { e.stopPropagation(); void loadDemo() }}>
                  载入示例图
                </button>
              </div>
            </div>
          ) : (
            <>
              {!singleView && (
                <div className="sk-pane">
                  <div className="sk-pane-head">
                    <span>原图</span>
                    <span>
                      {dims.w} × {dims.h}
                    </span>
                  </div>
                  <div className="sk-canvas-viewport sk-checker">
                    <img className="sk-canvas-img" src={srcUrl} alt="原图" />
                  </div>
                </div>
              )}
              <div className="sk-pane">
                <div className="sk-pane-head">
                  <span>去背景结果</span>
                  <span>{hintLabel}</span>
                </div>
                <div className="sk-canvas-viewport sk-checker">
                  {outUrl ? (
                    <img className="sk-canvas-img" src={outUrl} alt="去背景结果" />
                  ) : (
                    <span style={{ color: 'var(--sk-text-3)', fontSize: 12.5 }}>点击「开始去背景」</span>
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
            抠图引擎与参数
          </button>
        </div>
        <div className="sk-inspector-scroll">
          <div className="sk-section">
            <div className="sk-section-head"><span>抠图引擎</span></div>
            <div className="sk-seg is-block">
              <button
                type="button"
                className={`sk-seg-btn${opts.engine === 'solid' ? ' is-active' : ''}`}
                onClick={() => setOpts((o) => ({ ...o, engine: 'solid' }))}
              >
                纯色快速（0 流量）
              </button>
              <button
                type="button"
                className={`sk-seg-btn${opts.engine === 'ai' ? ' is-active' : ''}`}
                onClick={() => setOpts((o) => ({ ...o, engine: 'ai' }))}
              >
                AI 复杂抠图
              </button>
            </div>
            {opts.engine === 'ai' && (
              <div className="sk-callout is-info">
                <strong>IS-Net INT8（42.4 MB · Apache-2.0）</strong>
                <span>
                  {aiCached
                    ? '✓ 模型已缓存至本地浏览器，直接离线推理'
                    : '按需从 Cloudflare R2 加载，首次下载后永久缓存，全站共享'}
                </span>
              </div>
            )}
          </div>

          {opts.engine === 'solid' && (
            <div className="sk-section">
              <div className="sk-section-head">
                <span>背景色采样</span>
                <button type="button" className="sk-btn sk-btn-subtle sk-btn-xs" onClick={() => setOpts((o) => ({ ...DEFAULT_MATTE, engine: o.engine }))}>
                  恢复默认
                </button>
              </div>
              <div className="sk-seg is-block">
                <button
                  type="button"
                  className={`sk-seg-btn${opts.keyMode === 'auto' ? ' is-active' : ''}`}
                  onClick={() => setOpts((o) => ({ ...o, keyMode: 'auto' }))}
                >
                  自动检测
                </button>
                <button
                  type="button"
                  className={`sk-seg-btn${opts.keyMode === 'pick' ? ' is-active' : ''}`}
                  onClick={() => setOpts((o) => ({ ...o, keyMode: 'pick', keyHex: detectedHex }))}
                >
                  手动取色
                </button>
              </div>
              {opts.keyMode === 'auto' ? (
                <div className="sk-field-row">
                  <span className="sk-field-label">当前背景色</span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ width: 20, height: 16, borderRadius: 4, background: detectedHex, border: '1px solid var(--sk-border-strong)' }} />
                    <span className="sk-field-val">{detectedHex}</span>
                  </span>
                </div>
              ) : (
                <div className="sk-field-row">
                  <span className="sk-field-label">目标背景色</span>
                  <input type="color" value={opts.keyHex} onChange={(e) => setOpts((o) => ({ ...o, keyHex: e.target.value }))} />
                </div>
              )}

              {(
                [
                  ['tolerance', '颜色容差', 0, 120],
                  ['softness', '边缘软度', 0, 60],
                  ['erode', '边缘收缩（去白边）', 0, 3],
                  ['feather', '羽化', 0, 4],
                  ['despill', '去色溢出', 0, 100],
                  ['despeckle', '去噪强度', 0, 200],
                ] as const
              ).map(([key, label, min, max]) => (
                <div key={key} className="sk-field">
                  <div className="sk-field-row">
                    <span className="sk-field-label">{label}</span>
                    <span className="sk-field-val">{opts[key]}</span>
                  </div>
                  <input
                    type="range"
                    className="sk-range"
                    min={min}
                    max={max}
                    value={opts[key]}
                    onChange={(e) => setOpts((o) => ({ ...o, [key]: Number(e.target.value) }))}
                  />
                </div>
              ))}

              <label className="sk-check-row">
                <span>保护主体内部同色（白衣/眼白）</span>
                <input type="checkbox" checked={opts.keepInner} onChange={(e) => setOpts((o) => ({ ...o, keepInner: e.target.checked }))} />
              </label>
            </div>
          )}

          <div className="sk-section">
            <div className="sk-section-head"><span>输出设置</span></div>
            <div className="sk-field">
              <span className="sk-field-label">导出格式</span>
              <select className="sk-select" value={opts.format} onChange={(e) => setOpts((o) => ({ ...o, format: e.target.value as MatteOpts['format'] }))}>
                <option value="image/png">PNG（推荐无损透明）</option>
                <option value="image/webp">WebP（轻体积透明）</option>
              </select>
            </div>
            <div className="sk-field">
              <span className="sk-field-label">导出底色</span>
              <select className="sk-select" value={opts.bg} onChange={(e) => setOpts((o) => ({ ...o, bg: e.target.value as MatteOpts['bg'] }))}>
                <option value="transparent">透明背景</option>
                <option value="#FFFFFF">纯白底</option>
                <option value="#000000">纯黑底</option>
                <option value="checker">原图叠底检查</option>
                <option value="custom">自定义纯色</option>
              </select>
            </div>
            {opts.bg === 'custom' && (
              <div className="sk-field-row">
                <span className="sk-field-label">自定义底色</span>
                <input type="color" value={opts.bgColor} onChange={(e) => setOpts((o) => ({ ...o, bgColor: e.target.value }))} />
              </div>
            )}
          </div>
        </div>
      </aside>
    </>
  )
}
