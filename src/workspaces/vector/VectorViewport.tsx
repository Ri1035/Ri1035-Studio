import { useRef, useState, type PointerEvent as ReactPointerEvent, type WheelEvent as ReactWheelEvent } from 'react'
import { MoveHorizontal } from 'lucide-react'
import type { R2vViewMode } from '../../engines/vector/types'

interface Props {
  mode: R2vViewMode
  srcUrl: string
  svgUrl: string
  wireUrl: string
  w: number
  h: number
  zoom: number
  panX: number
  panY: number
  splitPos: number
  onZoomChange: (z: number) => void
  onPanChange: (x: number, y: number) => void
  onSplitChange: (p: number) => void
}

export function VectorViewport({
  mode,
  srcUrl,
  svgUrl,
  wireUrl,
  w,
  h,
  zoom,
  panX,
  panY,
  splitPos,
  onZoomChange,
  onPanChange,
  onSplitChange,
}: Props) {
  const dragRef = useRef<{ active: boolean; sx: number; sy: number; ox: number; oy: number }>({
    active: false,
    sx: 0,
    sy: 0,
    ox: 0,
    oy: 0,
  })
  const splitBoxRef = useRef<HTMLDivElement>(null)
  const [dragging, setDragging] = useState(false)
  const [sliding, setSliding] = useState(false)

  const onWheel = (e: ReactWheelEvent) => {
    e.preventDefault()
    const factor = e.deltaY < 0 ? 1.18 : 1 / 1.18
    onZoomChange(Math.max(0.5, Math.min(8, zoom * factor)))
  }

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('[data-split-handle]')) return
    e.preventDefault()
    dragRef.current = { active: true, sx: e.clientX, sy: e.clientY, ox: panX, oy: panY }
    setDragging(true)
    e.currentTarget.setPointerCapture?.(e.pointerId)
  }

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (sliding && splitBoxRef.current) {
      e.preventDefault()
      const r = splitBoxRef.current.getBoundingClientRect()
      const next = Math.max(0.03, Math.min(0.97, (e.clientX - r.left) / Math.max(1, r.width)))
      onSplitChange(next)
      return
    }
    if (!dragRef.current.active) return
    onPanChange(
      dragRef.current.ox + (e.clientX - dragRef.current.sx),
      dragRef.current.oy + (e.clientY - dragRef.current.sy),
    )
  }

  const stopDrag = () => {
    dragRef.current.active = false
    setDragging(false)
    setSliding(false)
  }

  const imgStyle = (raster: boolean) => ({
    transform: `translate(${panX.toFixed(1)}px, ${panY.toFixed(1)}px) scale(${zoom.toFixed(3)})`,
    imageRendering: (raster && zoom >= 2 ? 'pixelated' : 'auto') as 'pixelated' | 'auto',
  })

  if (mode === 'split' && svgUrl) {
    const pct = splitPos * 100
    return (
      <div className="sk-pane">
        <div className="sk-pane-head">
          <span>拉链对比（左侧原图 · 右侧矢量 SVG）</span>
          <span style={{ color: 'var(--sk-text-3)' }}>拖拽分割线或滚轮缩放至 800%</span>
        </div>
        <div
          ref={splitBoxRef}
          className="sk-split-stage sk-checker"
          onWheel={onWheel}
          onDragStart={(e) => e.preventDefault()}
          onPointerDown={(e) => {
            e.preventDefault()
            if ((e.target as HTMLElement).closest('[data-split-handle]')) {
              setSliding(true)
              e.currentTarget.setPointerCapture?.(e.pointerId)
              return
            }
            onPointerDown(e)
          }}
          onPointerMove={onPointerMove}
          onPointerUp={stopDrag}
          onPointerCancel={stopDrag}
        >
          <div className="sk-split-layer">
            <img src={svgUrl} alt="矢量结果" draggable={false} style={imgStyle(false)} />
          </div>
          <div
            className="sk-split-layer"
            style={{ clipPath: `inset(0 ${(100 - pct).toFixed(2)}% 0 0)` }}
          >
            <img src={srcUrl} alt="原图" draggable={false} style={imgStyle(true)} />
          </div>
          <div
            data-split-handle="1"
            className="sk-split-divider"
            role="slider"
            tabIndex={0}
            aria-label="拖拽对比原图与矢量结果"
            aria-valuemin={3}
            aria-valuemax={97}
            aria-valuenow={Math.round(pct)}
            style={{ left: `${pct.toFixed(2)}%`, pointerEvents: 'auto', cursor: 'ew-resize' }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowLeft') {
                e.preventDefault()
                onSplitChange(Math.max(0.03, splitPos - 0.03))
              } else if (e.key === 'ArrowRight') {
                e.preventDefault()
                onSplitChange(Math.min(0.97, splitPos + 0.03))
              }
            }}
          >
            <div className="sk-split-handle" aria-hidden="true">
              <MoveHorizontal size={15} strokeWidth={2.2} />
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (mode === 'vector' && svgUrl) {
    return (
      <div className="sk-pane">
        <div className="sk-pane-head">
          <span>矢量结果（SVG）</span>
          <span style={{ color: 'var(--sk-text-3)' }}>
            {w} × {h}
          </span>
        </div>
        <div
          className="sk-canvas-viewport sk-checker"
          style={{ cursor: dragging ? 'grabbing' : 'grab' }}
          onWheel={onWheel}
          onDragStart={(e) => e.preventDefault()}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={stopDrag}
          onPointerCancel={stopDrag}
        >
          <img className="sk-canvas-img" src={svgUrl} alt="矢量结果" draggable={false} style={imgStyle(false)} />
        </div>
      </div>
    )
  }

  if (mode === 'wire' && wireUrl) {
    return (
      <div className="sk-pane">
        <div className="sk-pane-head">
          <span>线框与锚点检视（蓝点为路径锚点）</span>
          <span style={{ color: 'var(--sk-text-3)' }}>支持滚轮放大至 800% 细看节点</span>
        </div>
        <div
          className="sk-canvas-viewport sk-checker"
          style={{ cursor: dragging ? 'grabbing' : 'grab' }}
          onWheel={onWheel}
          onDragStart={(e) => e.preventDefault()}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={stopDrag}
          onPointerCancel={stopDrag}
        >
          <img className="sk-canvas-img" src={wireUrl} alt="线框与锚点" draggable={false} style={imgStyle(false)} />
        </div>
      </div>
    )
  }

  return (
    <>
      <div className="sk-pane">
        <div className="sk-pane-head">
          <span>原图</span>
          <span style={{ color: 'var(--sk-text-3)' }}>
            {w} × {h}
          </span>
        </div>
        <div
          className="sk-canvas-viewport sk-checker"
          style={{ cursor: dragging ? 'grabbing' : 'grab' }}
          onWheel={onWheel}
          onDragStart={(e) => e.preventDefault()}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={stopDrag}
          onPointerCancel={stopDrag}
        >
          <img className="sk-canvas-img" src={srcUrl} alt="原图" draggable={false} style={imgStyle(true)} />
        </div>
      </div>

      <div className="sk-pane">
        <div className="sk-pane-head">
          <span>矢量化结果</span>
          <span style={{ color: 'var(--sk-text-3)' }}>
            {svgUrl ? '拖拽平移 · 滚轮缩放' : '等待转换'}
          </span>
        </div>
        <div
          className="sk-canvas-viewport sk-checker"
          style={{ cursor: svgUrl ? (dragging ? 'grabbing' : 'grab') : 'default' }}
          onWheel={svgUrl ? onWheel : undefined}
          onDragStart={(e) => e.preventDefault()}
          onPointerDown={svgUrl ? onPointerDown : undefined}
          onPointerMove={svgUrl ? onPointerMove : undefined}
          onPointerUp={svgUrl ? stopDrag : undefined}
          onPointerCancel={svgUrl ? stopDrag : undefined}
        >
          {svgUrl ? (
            <img className="sk-canvas-img" src={svgUrl} alt="矢量化结果" draggable={false} style={imgStyle(false)} />
          ) : (
            <div style={{ textAlign: 'center', color: 'var(--sk-text-3)', padding: 20 }}>
              <div style={{ fontWeight: 600, color: 'var(--sk-text-2)' }}>点击「开始转换」</div>
              <div style={{ fontSize: 12, marginTop: 4 }}>支持 800% 缩放、拉链对比与线框锚点检视</div>
            </div>
          )}
        </div>
      </div>
    </>
  )
}
