import { useCallback, useEffect, useRef, useState } from 'react'
import { Download, Play, RefreshCw, Send, Sparkles, Upload } from 'lucide-react'
import { mergeSameColorPaths } from '../../engines/vector/core/merge-paths.js'
import { EDGE_LABELS } from '../../engines/vector/presets'
import {
  downloadBlob,
  fmtBytes,
  gzipBlob,
  hasDrawable,
  localOptimizeSvg,
  readSvgFile,
  revokeUrl,
  stripExt,
} from '../../engines/vector/svgUtils'
import type { ProgressState, StatEntry, VectorSubTab } from '../../engines/vector/types'
import { ensurePaperLoaded, loadVendorEngine, svgoOptimize } from '../../engines/vector/vendorLoader'

interface Props {
  incomingFile: File | null
  onConsumedIncoming: () => void
  onSendToTab: (tab: VectorSubTab, file: File) => void
  onNotice: (msg: string, kind?: 'err' | 'info') => void
}

export function OptPanel({ incomingFile, onConsumedIncoming, onSendToTab, onNotice }: Props) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [src, setSrc] = useState('')
  const [srcSize, setSrcSize] = useState(0)
  const [out, setOut] = useState('')
  const [gzBlob, setGzBlob] = useState<Blob | null>(null)
  const [srcUrl, setSrcUrl] = useState('')
  const [outUrl, setOutUrl] = useState('')

  const [useSvgo, setUseSvgo] = useState(true)
  const [removeMeta, setRemoveMeta] = useState(true)
  const [removeEmpty, setRemoveEmpty] = useState(true)
  const [precision, setPrecision] = useState(2)
  const [wantGzip, setWantGzip] = useState(false)

  /* 有损几何后处理默认关闭，保持默认无损优化 */
  const [mergeOn, setMergeOn] = useState(false)
  const [mergeTol, setMergeTol] = useState(50)
  const [fragOn, setFragOn] = useState(false)
  const [fragTol, setFragTol] = useState(6)
  const [edgeSmooth, setEdgeSmooth] = useState(0)
  const [mergeNote, setMergeNote] = useState('')

  const [busy, setBusy] = useState(false)
  const [prog, setProg] = useState<ProgressState>({ active: false, pct: 0, label: '', state: 'idle' })
  const [stats, setStats] = useState<StatEntry[]>([])

  useEffect(() => {
    loadVendorEngine('svgo').catch(() => {})
  }, [])

  useEffect(() => {
    return () => {
      revokeUrl(srcUrl)
      revokeUrl(outUrl)
    }
  }, [srcUrl, outUrl])

  const loadFile = useCallback(
    async (f: File) => {
      try {
        const text = await readSvgFile(f)
        if (!/<svg[\s>]/i.test(text)) throw new Error('这不是一个有效的 SVG 文件')
        if (!hasDrawable(text)) throw new Error('这个 SVG 里没有任何可绘制内容')
        setFile(f)
        setSrc(text)
        setSrcSize(new Blob([text]).size)
        setOut('')
        setGzBlob(null)
        setMergeNote('')
        setStats([])
        setSrcUrl((prev) => {
          revokeUrl(prev)
          return URL.createObjectURL(new Blob([text], { type: 'image/svg+xml' }))
        })
        setOutUrl((prev) => {
          revokeUrl(prev)
          return ''
        })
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

  const runOptimize = async () => {
    if (!src) return
    setBusy(true)
    setProg({ active: true, pct: 18, label: '解析 SVG 结构', state: 'running' })
    const t0 = performance.now()
    try {
      let result = src
      const minArea = fragOn ? fragTol : 0
      if (mergeOn || minArea > 0) {
        setProg({ active: true, pct: 34, label: '几何后处理', state: 'running' })
        try {
          await ensurePaperLoaded()
          const mr = await mergeSameColorPaths(result, {
            tolerance: mergeTol / 100,
            minArea,
            edgeSmooth,
            merge: mergeOn,
            onProgress: (p: number, lbl: string) =>
              setProg({ active: true, pct: 30 + Math.round(p * 0.25), label: lbl, state: 'running' }),
          })
          result = mr.svg
          if (mr.stats) {
            setMergeNote(`图形 ${mr.stats.beforeShapes} → ${mr.stats.afterShapes}（${mr.stats.colorCount} 色）`)
          }
        } catch (err) {
          setMergeNote(`几何后处理跳过：${err instanceof Error ? err.message : String(err)}`)
        }
      } else {
        setMergeNote('')
      }

      if (useSvgo) {
        setProg({ active: true, pct: 66, label: 'SVGO v4 压缩', state: 'running' })
        try {
          const overrides: Record<string, boolean> = {}
          if (!removeMeta) {
            overrides.removeMetadata = false
            overrides.removeComments = false
            overrides.removeDesc = false
          }
          if (!removeEmpty) overrides.removeEmptyContainers = false
          const plugins = Object.keys(overrides).length
            ? [{ name: 'preset-default', params: { overrides } }]
            : ['preset-default']
          result = await svgoOptimize(result, { multipass: true, floatPrecision: precision, plugins })
        } catch {
          result = localOptimizeSvg(result, { meta: removeMeta, empty: removeEmpty, precision })
        }
      } else {
        setProg({ active: true, pct: 66, label: '本地轻量压缩', state: 'running' })
        result = localOptimizeSvg(result, { meta: removeMeta, empty: removeEmpty, precision })
      }

      let gz: Blob | null = null
      if (wantGzip) {
        setProg({ active: true, pct: 90, label: '生成 SVGZ', state: 'running' })
        gz = await gzipBlob(result)
      }

      const ms = performance.now() - t0
      const outSize = new Blob([result]).size
      const saved = srcSize > 0 ? (1 - outSize / srcSize) * 100 : 0
      setOut(result)
      setGzBlob(gz)
      setOutUrl((prev) => {
        revokeUrl(prev)
        return URL.createObjectURL(new Blob([result], { type: 'image/svg+xml' }))
      })
      setStats([
        { label: '原始体积', value: fmtBytes(srcSize) },
        { label: '优化后', value: fmtBytes(outSize) },
        { label: '节省', value: `${saved > 0 ? saved.toFixed(1) : '0'}%` },
        gz
          ? { label: 'SVGZ', value: fmtBytes(gz.size) }
          : { label: '耗时', value: ms.toFixed(1), unit: 'ms' },
      ])
      setProg({ active: false, pct: 100, label: `完成 · ${ms.toFixed(0)}ms`, state: 'done' })
    } catch (err) {
      setProg({ active: false, pct: 0, label: '优化失败', state: 'error' })
      onNotice(`优化失败：${err instanceof Error ? err.message : String(err)}`, 'err')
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
            <span className="sk-stage-title">SVG 优化压缩</span>
            <span className="sk-stage-hint">{file ? `${file.name} · ${fmtBytes(srcSize)}` : 'SVGO v4 默认无损压缩'}</span>
          </div>
          <div className="sk-btn-row">
            {file && (
              <button type="button" className="sk-btn sk-btn-ghost" onClick={() => fileRef.current?.click()}>
                <RefreshCw size={13} /> 换图
              </button>
            )}
            <button type="button" className="sk-btn sk-btn-primary" disabled={!file || busy} onClick={() => void runOptimize()}>
              <Play size={13} /> {busy ? '优化中…' : '开始优化'}
            </button>
            {out && file && (
              <>
                <button
                  type="button"
                  className="sk-btn sk-btn-ghost"
                  onClick={() => downloadBlob(new Blob([out], { type: 'image/svg+xml' }), `${stripExt(file.name)}.min.svg`)}
                >
                  <Download size={13} /> 下载 SVG
                </button>
                {gzBlob && (
                  <button
                    type="button"
                    className="sk-btn sk-btn-ghost"
                    onClick={() => downloadBlob(gzBlob, `${stripExt(file.name)}.min.svgz`)}
                  >
                    <Download size={13} /> SVGZ
                  </button>
                )}
                <button
                  type="button"
                  className="sk-btn sk-btn-subtle"
                  onClick={() => onSendToTab('v2r', new File([out], `${stripExt(file.name)}.min.svg`, { type: 'image/svg+xml' }))}
                >
                  <Send size={13} /> 转位图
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
                <Sparkles size={24} />
              </div>
              <div className="sk-empty-title">点击选择或拖拽 SVG / SVGZ 到此处开始优化</div>
              <div className="sk-empty-sub">SVGO v4 默认无损压缩，自动保留 viewBox，支持同步生成 SVGZ</div>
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
                  <span>原始 SVG</span>
                  <span>{fmtBytes(srcSize)}</span>
                </div>
                <div className="sk-canvas-viewport sk-checker">
                  <img className="sk-canvas-img" src={srcUrl} alt="原始 SVG" />
                </div>
              </div>
              <div className="sk-pane">
                <div className="sk-pane-head">
                  <span>优化结果</span>
                  <span>{out ? fmtBytes(new Blob([out]).size) : '等待优化'}</span>
                </div>
                <div className="sk-canvas-viewport sk-checker">
                  {outUrl ? (
                    <img className="sk-canvas-img" src={outUrl} alt="优化后 SVG" />
                  ) : (
                    <span style={{ color: 'var(--sk-text-3)', fontSize: 12.5 }}>点击「开始优化」生成结果</span>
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
            优化设置
          </button>
        </div>
        <div className="sk-inspector-scroll">
          <div className="sk-section">
            <div className="sk-section-head"><span>SVGO 无损清理</span></div>
            <label className="sk-check-row">
              <span>启用 SVGO v4 多轮优化</span>
              <input type="checkbox" checked={useSvgo} onChange={(e) => setUseSvgo(e.target.checked)} />
            </label>
            <label className="sk-check-row">
              <span>清理注释与元数据</span>
              <input type="checkbox" checked={removeMeta} onChange={(e) => setRemoveMeta(e.target.checked)} />
            </label>
            <label className="sk-check-row">
              <span>移除空容器</span>
              <input type="checkbox" checked={removeEmpty} onChange={(e) => setRemoveEmpty(e.target.checked)} />
            </label>
            <div className="sk-field">
              <div className="sk-field-row">
                <span className="sk-field-label">坐标小数精度</span>
                <span className="sk-field-val">{precision}</span>
              </div>
              <input type="range" className="sk-range" min={0} max={6} value={precision} onChange={(e) => setPrecision(Number(e.target.value))} />
            </div>
            <label className="sk-check-row">
              <span>同步导出 Gzip 压缩（.svgz）</span>
              <input type="checkbox" checked={wantGzip} onChange={(e) => setWantGzip(e.target.checked)} />
            </label>
          </div>

          <div className="sk-section">
            <div className="sk-section-head"><span>可选几何后处理（默认关闭）</span></div>
            <label className="sk-check-row">
              <span>合并同色重叠路径</span>
              <input type="checkbox" checked={mergeOn} onChange={(e) => setMergeOn(e.target.checked)} />
            </label>
            {mergeOn && (
              <div className="sk-field">
                <div className="sk-field-row">
                  <span className="sk-field-label">合并容差</span>
                  <span className="sk-field-val">{(mergeTol / 100).toFixed(2)}</span>
                </div>
                <input type="range" className="sk-range" min={1} max={200} value={mergeTol} onChange={(e) => setMergeTol(Number(e.target.value))} />
              </div>
            )}
            <label className="sk-check-row">
              <span>清除极小碎块</span>
              <input type="checkbox" checked={fragOn} onChange={(e) => setFragOn(e.target.checked)} />
            </label>
            {fragOn && (
              <div className="sk-field">
                <div className="sk-field-row">
                  <span className="sk-field-label">碎块面积上限（px²）</span>
                  <span className="sk-field-val">{fragTol}</span>
                </div>
                <input type="range" className="sk-range" min={1} max={40} value={fragTol} onChange={(e) => setFragTol(Number(e.target.value))} />
              </div>
            )}
            <div className="sk-field">
              <div className="sk-field-row">
                <span className="sk-field-label">边缘平滑</span>
                <span className="sk-field-val">{EDGE_LABELS[edgeSmooth]}</span>
              </div>
              <input type="range" className="sk-range" min={0} max={3} value={edgeSmooth} onChange={(e) => setEdgeSmooth(Number(e.target.value))} />
            </div>
            {mergeNote && <div className="sk-callout is-info">{mergeNote}</div>}
          </div>
        </div>
      </aside>
    </>
  )
}
