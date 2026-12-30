import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Archive,
  ClipboardPaste,
  Download,
  Grid3X3,
  Image as ImageIcon,
  LayoutGrid,
  Plus,
  Trash2,
  UploadCloud,
} from 'lucide-react'
import { saveBlob } from '../../../../engines/photo/utils/download'
import { zipBlobs } from '../../../../engines/photo/utils/zip'
import { useStudioTransfer } from '../../../../shared/transferStore'
import { useGlobalFileDrop } from '../../../../shared/useGlobalFileDrop'

function blobToTransferFile(blob: Blob, name: string): File {
  return new File([blob], name, { type: blob.type || 'image/png' })
}

interface SplitPiece {
  blob: Blob
  url: string
  index: number
  row: number
  col: number
}

const GRID_PRESETS = [
  { label: '九宫格 3×3', r: 3, c: 3 },
  { label: '四宫格 2×2', r: 2, c: 2 },
  { label: '六宫格 2×3', r: 2, c: 3 },
  { label: '横三图 1×3', r: 1, c: 3 },
  { label: '竖三图 3×1', r: 3, c: 1 },
] as const

interface Props {
  fallbackSrc?: string | null
  fallbackName?: string
  fallbackWidth?: number
  fallbackHeight?: number
  onOpenCollage: () => void
}

/**
 * 网格切图三栏大画布工作区：
 * 中央提供统一拖放/粘贴大图片框 + 实时高亮行列切线与区块编号叠加，
 * 右侧提供预设/行列滑块、单块像素预览、一键切分、ZIP 打包与直发拼图工坊。
 */
export function SplitPanel({
  fallbackSrc,
  fallbackName,
  fallbackWidth,
  fallbackHeight,
  onOpenCollage,
}: Props) {
  const sendFile = useStudioTransfer((s) => s.sendFile)
  const sendFiles = useStudioTransfer((s) => s.sendFiles)
  const [sourceUrl, setSourceUrl] = useState<string | null>(null)
  const [sourceOwned, setSourceOwned] = useState(false)
  const [fileName, setFileName] = useState('split')
  const [rows, setRows] = useState(3)
  const [cols, setCols] = useState(3)
  const [showNumbers, setShowNumbers] = useState(true)
  const [imgSize, setImgSize] = useState({ w: 0, h: 0 })
  const [pieces, setPieces] = useState<SplitPiece[]>([])
  const [stageTab, setStageTab] = useState<'guide' | 'result'>('guide')
  const [error, setError] = useState('')
  const [zipping, setZipping] = useState(false)

  const fileRef = useRef<HTMLInputElement>(null)
  const sourceRef = useRef<string | null>(null)
  const piecesRef = useRef<SplitPiece[]>([])

  const clearPieces = useCallback(() => {
    for (const p of piecesRef.current) URL.revokeObjectURL(p.url)
    piecesRef.current = []
    setPieces([])
    setStageTab('guide')
  }, [])

  useEffect(() => {
    return () => {
      if (sourceOwned && sourceRef.current) URL.revokeObjectURL(sourceRef.current)
      for (const p of piecesRef.current) URL.revokeObjectURL(p.url)
    }
  }, [sourceOwned])

  const activeSrc = sourceUrl ?? fallbackSrc ?? null
  const activeName = sourceUrl ? fileName : fallbackName?.replace(/\.[^.]+$/, '') || 'image'
  const activeW = sourceUrl ? imgSize.w : (fallbackWidth ?? imgSize.w)
  const activeH = sourceUrl ? imgSize.h : (fallbackHeight ?? imgSize.h)
  const tileW = activeW > 0 ? Math.floor(activeW / Math.max(1, cols)) : 0
  const tileH = activeH > 0 ? Math.floor(activeH / Math.max(1, rows)) : 0

  const loadFile = useCallback(
    (file: File) => {
      if (!file.type.startsWith('image/')) {
        setError('请选择有效的图片文件')
        return
      }
      setError('')
      clearPieces()
      const nextUrl = URL.createObjectURL(file)
      const img = new Image()
      img.onload = () => {
        if (sourceOwned && sourceRef.current) URL.revokeObjectURL(sourceRef.current)
        sourceRef.current = nextUrl
        setSourceOwned(true)
        setSourceUrl(nextUrl)
        setImgSize({ w: img.naturalWidth, h: img.naturalHeight })
        setFileName(file.name.replace(/\.[^.]+$/, '') || 'image')
      }
      img.onerror = () => {
        URL.revokeObjectURL(nextUrl)
        setError('图片解码失败，请更换文件')
      }
      img.src = nextUrl
    },
    [clearPieces, sourceOwned],
  )

  const { dragging, dismiss } = useGlobalFileDrop({
    enabled: true,
    onDropFiles: (list) => {
      const first = Array.from(list).find((f) => f.type.startsWith('image/'))
      if (first) loadFile(first)
    },
  })

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const file = Array.from(e.clipboardData?.files ?? []).find((f) => f.type.startsWith('image/'))
      if (!file) return
      e.preventDefault()
      loadFile(file)
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [loadFile])

  const runSplit = () => {
    if (!activeSrc) return
    setError('')
    const img = new Image()
    img.onload = async () => {
      const r = Math.max(1, Math.min(10, rows))
      const c = Math.max(1, Math.min(10, cols))
      const pw = Math.floor(img.naturalWidth / c)
      const ph = Math.floor(img.naturalHeight / r)
      if (pw < 1 || ph < 1) {
        setError('分割行列过多，单块宽高不足 1 像素')
        return
      }
      setImgSize({ w: img.naturalWidth, h: img.naturalHeight })
      clearPieces()
      const next: SplitPiece[] = []
      for (let i = 0; i < r; i++) {
        for (let j = 0; j < c; j++) {
          const canvas = document.createElement('canvas')
          canvas.width = pw
          canvas.height = ph
          const ctx = canvas.getContext('2d')
          if (!ctx) continue
          ctx.drawImage(img, j * pw, i * ph, pw, ph, 0, 0, pw, ph)
          const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'))
          if (!blob) continue
          next.push({
            blob,
            url: URL.createObjectURL(blob),
            index: i * c + j + 1,
            row: i + 1,
            col: j + 1,
          })
        }
      }
      piecesRef.current = next
      setPieces(next)
      setStageTab('result')
    }
    img.onerror = () => setError('图片读取失败')
    img.src = activeSrc
  }

  const downloadZip = async () => {
    if (pieces.length === 0) return
    setZipping(true)
    try {
      const blob = await zipBlobs(
        pieces.map((p) => ({
          name: `${activeName}_${String(p.index).padStart(2, '0')}.png`,
          blob: p.blob,
        })),
      )
      saveBlob(blob, `${activeName}-切图-${rows}x${cols}.zip`)
    } finally {
      setZipping(false)
    }
  }

  const sendAllToCollage = () => {
    if (pieces.length === 0) return
    sendFiles(
      'collage',
      pieces
        .slice(0, 16)
        .map((p) => blobToTransferFile(p.blob, `${activeName}_${String(p.index).padStart(2, '0')}.png`)),
      '网格切图',
    )
    onOpenCollage()
  }

  const resetImage = () => {
    clearPieces()
    if (sourceOwned && sourceRef.current) {
      URL.revokeObjectURL(sourceRef.current)
      sourceRef.current = null
    }
    setSourceOwned(false)
    setSourceUrl(null)
    setImgSize({ w: 0, h: 0 })
  }

  const cellCount = rows * cols

  return (
    <>
      <section className="photo-stage">
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) loadFile(f)
          }}
        />

        {!activeSrc ? (
          <div className="stage-empty-wrap">
            <div
              className="dropzone"
              role="button"
              tabIndex={0}
              onClick={() => fileRef.current?.click()}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  fileRef.current?.click()
                }
              }}
            >
              <div className="dropzone-icon">
                <UploadCloud size={28} />
              </div>
              <div className="dropzone-title">拖拽图片到此处，开始实时网格切图</div>
              <div className="dropzone-hint">
                实时预览九宫格与自定义行列切线 · 切完可一键打包 ZIP 或直发拼图工坊
              </div>
              <div className="dropzone-shortcut">
                <ClipboardPaste size={13} />
                <span>
                  支持任意处拖放，或按 <kbd>Ctrl+V</kbd> 直接粘贴图片
                </span>
              </div>
            </div>
          </div>
        ) : (
          <>
            <div className="stage-topbar">
              <div className="stage-stats">
                <strong>{activeName}</strong>
                {activeW > 0 && activeH > 0 && (
                  <>
                    <span className="stage-dot">·</span>
                    <span>
                      {activeW}×{activeH} px
                    </span>
                  </>
                )}
                <span className="stage-dot">·</span>
                <span className="hero-dim-pill est">
                  {rows}×{cols} = {cellCount} 块{tileW > 0 ? `（每块 ${tileW}×${tileH} px）` : ''}
                </span>
              </div>

              <div className="stage-top-actions">
                {pieces.length > 0 && (
                  <div className="stage-view-toggle" role="tablist" aria-label="切图视图">
                    <button
                      type="button"
                      className={`view-tab${stageTab === 'guide' ? ' active' : ''}`}
                      onClick={() => setStageTab('guide')}
                    >
                      <ImageIcon size={13} /> 切线预览
                    </button>
                    <button
                      type="button"
                      className={`view-tab${stageTab === 'result' ? ' active' : ''}`}
                      onClick={() => setStageTab('result')}
                    >
                      <Grid3X3 size={13} /> 切片 ({pieces.length})
                    </button>
                  </div>
                )}
                <button
                  type="button"
                  className="stage-tool-btn"
                  onClick={() => fileRef.current?.click()}
                >
                  <Plus size={14} /> 更换图片
                </button>
                {sourceUrl && (
                  <button type="button" className="stage-tool-btn ghost" onClick={resetImage}>
                    <Trash2 size={14} /> 清除
                  </button>
                )}
              </div>
            </div>

            {error && <div className="stage-notice">{error}</div>}

            {stageTab === 'result' && pieces.length > 0 ? (
              <div className="stage-list-scroll">
                <div
                  className="split-grid"
                  style={{ gridTemplateColumns: `repeat(${Math.min(cols, 5)}, minmax(0, 1fr))` }}
                >
                  {pieces.map((item) => {
                    const tileName = `${activeName}_${String(item.index).padStart(2, '0')}.png`
                    return (
                      <div key={item.index} className="split-card">
                        <img src={item.url} alt={`${item.row}x${item.col}`} />
                        <div className="split-card-foot">
                          <span>
                            #{item.index} ({item.row},{item.col})
                          </span>
                          <div style={{ display: 'inline-flex', gap: 2 }}>
                            <button
                              type="button"
                              className="icon-btn"
                              title="发送到拼图工坊"
                              onClick={() => {
                                sendFile('collage', blobToTransferFile(item.blob, tileName), '网格切图')
                                onOpenCollage()
                              }}
                            >
                              <LayoutGrid size={12} />
                            </button>
                            <button
                              type="button"
                              className="icon-btn"
                              title="下载此块"
                              onClick={() => saveBlob(item.blob, tileName)}
                            >
                              <Download size={13} />
                            </button>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            ) : (
              <div className="stage-canvas-layout">
                <div className="hero-viewport">
                  <div className="hero-surface">
                    <div className="hero-media-frame split-guide-frame">
                      <img
                        src={activeSrc}
                        alt={activeName}
                        className="hero-img"
                        draggable={false}
                        onLoad={(e) => {
                          if (!sourceUrl && imgSize.w === 0) {
                            const el = e.currentTarget
                            setImgSize({ w: el.naturalWidth, h: el.naturalHeight })
                          }
                        }}
                      />
                      <div
                        className="split-overlay-grid"
                        style={{
                          gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
                          gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
                        }}
                        aria-hidden="true"
                      >
                        {Array.from({ length: cellCount }, (_, idx) => (
                          <div key={idx} className="split-overlay-cell">
                            {showNumbers && cellCount <= 36 && <span>{idx + 1}</span>}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </section>

      <aside className="photo-inspector" aria-label="网格切图参数">
        <div className="inspector-header">
          <div className="inspector-title-row">
            <h2 className="inspector-title">网格切图</h2>
            <span className="inspector-group-pill">尺寸</span>
          </div>
          <p className="inspector-desc">在原图上实时预览切线分布，无损切分为多张 PNG</p>
        </div>

        <div className="inspector-body">
          <div className="panel">
            <div className="field">
              <span className="field-label">快捷预设</span>
              <div className="preset-row">
                {GRID_PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    className={`preset-chip${rows === p.r && cols === p.c ? ' active' : ''}`}
                    onClick={() => {
                      setRows(p.r)
                      setCols(p.c)
                      setStageTab('guide')
                    }}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="field">
              <div className="field-head">
                <span className="field-label">纵向行数</span>
                <span className="range-value">{rows} 行</span>
              </div>
              <input
                className="glass-range"
                type="range"
                min={1}
                max={10}
                value={rows}
                onChange={(e) => {
                  setRows(Number(e.target.value))
                  setStageTab('guide')
                }}
              />
            </div>

            <div className="field">
              <div className="field-head">
                <span className="field-label">横向列数</span>
                <span className="range-value">{cols} 列</span>
              </div>
              <input
                className="glass-range"
                type="range"
                min={1}
                max={10}
                value={cols}
                onChange={(e) => {
                  setCols(Number(e.target.value))
                  setStageTab('guide')
                }}
              />
            </div>

            <label className="auto-run-row">
              <input
                type="checkbox"
                checked={showNumbers}
                onChange={(e) => setShowNumbers(e.target.checked)}
              />
              <span>在切线预览中显示块序号</span>
            </label>

            {tileW > 0 && tileH > 0 && (
              <div className="dpi-ruler-card">
                <div className="dpi-ruler-row">
                  <span>单块像素</span>
                  <strong>
                    {tileW} × {tileH} px
                  </strong>
                </div>
                <div className="dpi-ruler-row">
                  <span>切片总数</span>
                  <strong>{cellCount} 张 PNG</strong>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="inspector-footer">
          <button
            type="button"
            className="glossy-btn full-width"
            disabled={!activeSrc}
            onClick={runSplit}
          >
            <Grid3X3 size={15} />
            {activeSrc ? `切分为 ${cellCount} 块` : '请先导入图片'}
          </button>

          {pieces.length > 0 && (
            <>
              <button
                type="button"
                className="glossy-btn secondary full-width"
                disabled={zipping}
                onClick={() => void downloadZip()}
              >
                <Archive size={15} />
                {zipping ? '正在打包 ZIP…' : `打包下载 ZIP（${pieces.length} 张）`}
              </button>
              <button
                type="button"
                className="glossy-btn secondary full-width"
                onClick={sendAllToCollage}
              >
                <LayoutGrid size={15} />
                {pieces.length > 16 ? '前 16 张直发拼图工坊' : '全部直发拼图工坊'}
              </button>
            </>
          )}
        </div>
      </aside>

      {dragging && (
        <div className="photo-drop-overlay" onClick={dismiss} aria-hidden="true">
          <div className="photo-drop-overlay-card">
            <UploadCloud size={34} />
            <strong>松手即可导入到「网格切图」</strong>
            <span>原图实时显示切线分布 · 纯本地处理绝不上传</span>
          </div>
        </div>
      )}
    </>
  )
}
