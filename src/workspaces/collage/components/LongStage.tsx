import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ImagePlus, Upload } from 'lucide-react'
import { useI18n } from '../i18n'
import type { LongStore } from '../hooks/useLongCollage'
import { drawLongCollage } from '../../../engines/collage/lib/longCollage'
import {
  drawRotatedSelectionBox,
  drawText,
  drawWatermark,
  isPointInRotatedBox,
  snapToCenter,
  type RotatedBox,
} from '../../../engines/collage/lib/render'
import type { TextItem } from '../../../engines/collage/types'

/** 预览画布的安全主轴上限，防止超大图触发浏览器 canvas 尺寸限制 */
const PREVIEW_MAX_MAIN = 14000
const TAP_THRESHOLD = 6

interface Props {
  store: LongStore
  selectedTextId: string | null
  onSelectText: (id: string | null) => void
  onEditText?: (id: string) => void
}

interface TextDrag {
  pointerId: number
  textId: string
  startX: number
  startY: number
  startTextX: number
  startTextY: number
  moved: boolean
}

export function LongStage({ store, selectedTextId, onSelectText, onEditText }: Props) {
  const { t } = useI18n()
  const { scene, layout, setViewY, updateText, removeText, texts } = store
  const isHorizontal = scene.style.direction === 'horizontal'
  const scrollerRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const baseCanvasRef = useRef<HTMLCanvasElement>(document.createElement('canvas'))
  const baseCacheRef = useRef<{
    photos: typeof scene.photos
    style: typeof scene.style
    designSize: number
    drawW: number
    drawH: number
  } | null>(null)
  const textDrag = useRef<TextDrag | null>(null)
  const textDragRaf = useRef<number | null>(null)
  const pendingTextMove = useRef<{ id: string; x: number; y: number; snapX: boolean; snapY: boolean } | null>(null)
  const [boxSize, setBoxSize] = useState({ w: 0, h: 0 })
  const [snapGuides, setSnapGuides] = useState<{ x: boolean; y: boolean }>({ x: false, y: false })

  // 预览绘制尺寸：纵向铺满可用宽、横向铺满可用高，主轴封顶 PREVIEW_MAX_MAIN
  const drawSize = useMemo(() => {
    if (isHorizontal) {
      const designH = Math.max(1, layout.height)
      const availH = Math.max(260, Math.min(560, boxSize.h - 110))
      let drawH = Math.max(240, Math.round(availH))
      let drawW = Math.max(1, Math.round((layout.width / designH) * drawH))
      if (drawW > PREVIEW_MAX_MAIN) {
        drawW = PREVIEW_MAX_MAIN
        drawH = Math.max(1, Math.round((designH / Math.max(1, layout.width)) * drawW))
      }
      return { designSize: designH, drawW, drawH, targetAxis: drawH }
    }
    const designW = Math.max(1, layout.width)
    let drawW = Math.max(designW, Math.round(boxSize.w))
    if (layout.height > 0 && (layout.height / designW) * drawW > PREVIEW_MAX_MAIN) {
      drawW = Math.max(1, Math.floor((PREVIEW_MAX_MAIN * designW) / layout.height))
    }
    const drawH = Math.max(1, Math.round((layout.height / designW) * drawW))
    return { designSize: designW, drawW, drawH, targetAxis: drawW }
  }, [layout, boxSize, isHorizontal])

  useEffect(() => {
    const el = scrollerRef.current
    if (!el) return
    const ro = new ResizeObserver((entries) => {
      const cr = entries[0]?.contentRect
      if (cr) setBoxSize({ w: cr.width, h: cr.height })
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // Delete/Backspace 删除选中文字，Escape 取消选中
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedTextId) {
        e.preventDefault()
        removeText(selectedTextId)
        onSelectText(null)
      } else if (e.key === 'Escape' && selectedTextId) {
        onSelectText(null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selectedTextId, removeText, onSelectText])

  const handleScroll = useCallback(() => {
    const el = scrollerRef.current
    if (!el || el.scrollHeight <= 0) return
    setViewY((el.scrollTop + el.clientHeight / 2) / el.scrollHeight)
  }, [setViewY])

  /** 计算文字在画布坐标系里的旋转包围盒（精确支持任意旋转角度与胶囊底色） */
  const textBox = useCallback((text: TextItem, w: number, h: number): RotatedBox | null => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!ctx || !text.content || w <= 0 || h <= 0) return null
    const scale = w / 1600
    const fontSize = Math.max(1, text.fontSize * scale)
    ctx.font = `${text.italic ? 'italic ' : ''}${text.bold ? '700 ' : '400 '}${fontSize}px "${text.fontFamily}", sans-serif`
    const letterSpacing = (text.letterSpacing ?? 0) * scale
    const lines = text.content.split('\n')
    let maxW = 0
    for (const line of lines) {
      const lw = ctx.measureText(line).width + Math.max(0, line.length - 1) * letterSpacing
      maxW = Math.max(maxW, lw)
    }
    const lineHeight = fontSize * (text.lineHeight ?? 1.25)
    const padX = text.bgColor ? (text.bgPadding ?? 14) * 1.45 * scale * 2 : 0
    const padY = text.bgColor ? (text.bgPadding ?? 14) * 0.72 * scale * 2 : 0
    const W = (maxW + padX) * (text.scaleX ?? 1)
    const H = (lines.length * lineHeight + padY) * (text.scaleY ?? 1)
    const shear = Math.abs(Math.tan(((text.skewX ?? 0) * Math.PI) / 180)) * H * 0.5
    return {
      cx: text.x * w,
      cy: text.y * h,
      w: W + shear * 2,
      h: H,
      rotationDeg: text.rotation ?? 0,
    }
  }, [])

  // 基础层按需缓存 + 动态层（文字 / 水印 / 旋转选中框 / 中心磁吸线）
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !drawSize || scene.photos.length === 0) return
    const { designSize, drawW, drawH, targetAxis } = drawSize
    const base = baseCanvasRef.current
    const prev = baseCacheRef.current
    const baseDirty =
      !prev ||
      prev.photos !== scene.photos ||
      prev.style !== scene.style ||
      prev.designSize !== designSize ||
      prev.drawW !== drawW ||
      prev.drawH !== drawH ||
      base.width !== drawW ||
      base.height !== drawH

    if (baseDirty) {
      if (base.width !== drawW) base.width = drawW
      if (base.height !== drawH) base.height = drawH
      const bCtx = base.getContext('2d')
      if (bCtx) {
        drawLongCollage(bCtx, { ...scene, style: { ...scene.style, width: designSize } }, targetAxis, {
          layers: 'base',
          checkerboard: scene.style.transparent,
        })
        baseCacheRef.current = {
          photos: scene.photos,
          style: scene.style,
          designSize,
          drawW,
          drawH,
        }
      }
    }

    if (canvas.width !== drawW) canvas.width = drawW
    if (canvas.height !== drawH) canvas.height = drawH
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    if (base.width === drawW && base.height === drawH) ctx.drawImage(base, 0, 0)

    if (scene.texts) {
      for (const text of scene.texts) {
        drawText(ctx, text, drawW, drawH)
      }
    }
    if (scene.watermark) {
      drawWatermark(ctx, scene.watermark, scene.watermarkImage ?? null, drawW, drawH)
    }

    // 中心磁吸参考线
    if (snapGuides.x || snapGuides.y) {
      ctx.save()
      ctx.setLineDash([6, 4])
      ctx.lineWidth = 1.5
      if (snapGuides.x) {
        ctx.strokeStyle = '#2192eb'
        ctx.beginPath()
        ctx.moveTo(drawW / 2, 0)
        ctx.lineTo(drawW / 2, drawH)
        ctx.stroke()
      }
      if (snapGuides.y) {
        ctx.strokeStyle = '#ff7b95'
        ctx.beginPath()
        ctx.moveTo(0, drawH / 2)
        ctx.lineTo(drawW, drawH / 2)
        ctx.stroke()
      }
      ctx.restore()
    }

    // 旋转贴合选中虚线框
    if (selectedTextId) {
      const st = texts.find((ite) => ite.id === selectedTextId)
      const box = st ? textBox(st, drawW, drawH) : null
      if (box) {
        drawRotatedSelectionBox(ctx, box, '#2192eb', 6)
      }
    }
  }, [scene, selectedTextId, drawSize, texts, textBox, snapGuides])

  /** 精确旋转命中测试 */
  const textAt = useCallback(
    (clientX: number, clientY: number): string | null => {
      const canvas = canvasRef.current
      if (!canvas || scene.photos.length === 0) return null
      const rect = canvas.getBoundingClientRect()
      if (rect.width <= 0 || rect.height <= 0) return null
      const x = ((clientX - rect.left) * canvas.width) / rect.width
      const y = ((clientY - rect.top) * canvas.height) / rect.height
      for (let i = texts.length - 1; i >= 0; i--) {
        const box = textBox(texts[i], canvas.width, canvas.height)
        if (box && isPointInRotatedBox(x, y, box, 6)) return texts[i].id
      }
      return null
    },
    [texts, textBox, scene.photos.length],
  )

  const onPointerDown = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      const id = textAt(e.clientX, e.clientY)
      if (!id) {
        onSelectText(null)
        textDrag.current = null
        return
      }
      const text = texts.find((it) => it.id === id)
      if (!text) return
      onSelectText(id)
      textDrag.current = {
        pointerId: e.pointerId,
        textId: id,
        startX: e.clientX,
        startY: e.clientY,
        startTextX: text.x,
        startTextY: text.y,
        moved: false,
      }
      e.currentTarget.setPointerCapture?.(e.pointerId)
    },
    [textAt, texts, onSelectText],
  )

  const onPointerMove = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      const td = textDrag.current
      if (!td || td.pointerId !== e.pointerId) return
      const canvas = canvasRef.current
      const rect = canvas?.getBoundingClientRect()
      if (!rect || rect.width <= 0 || rect.height <= 0) return
      const dx = e.clientX - td.startX
      const dy = e.clientY - td.startY
      if (!td.moved && Math.hypot(dx, dy) < TAP_THRESHOLD) return
      td.moved = true
      const rawX = Math.min(1, Math.max(0, td.startTextX + dx / rect.width))
      const rawY = Math.min(1, Math.max(0, td.startTextY + dy / rect.height))
      const snapped = snapToCenter(rawX, rawY)
      pendingTextMove.current = {
        id: td.textId,
        x: snapped.x,
        y: snapped.y,
        snapX: snapped.snapX,
        snapY: snapped.snapY,
      }
      if (textDragRaf.current == null) {
        textDragRaf.current = requestAnimationFrame(() => {
          textDragRaf.current = null
          const p = pendingTextMove.current
          pendingTextMove.current = null
          if (p) {
            updateText(p.id, { x: p.x, y: p.y })
            setSnapGuides({ x: p.snapX, y: p.snapY })
          }
        })
      }
    },
    [updateText],
  )

  const onPointerUp = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (textDrag.current?.pointerId === e.pointerId) {
        if (textDragRaf.current != null) {
          cancelAnimationFrame(textDragRaf.current)
          textDragRaf.current = null
        }
        const p = pendingTextMove.current
        pendingTextMove.current = null
        if (p) updateText(p.id, { x: p.x, y: p.y })
        textDrag.current = null
        setSnapGuides({ x: false, y: false })
      }
    },
    [updateText],
  )

  const onDoubleClick = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      const id = textAt(e.clientX, e.clientY)
      if (id && onEditText) onEditText(id)
    },
    [textAt, onEditText],
  )

  if (scene.photos.length === 0) {
    return (
      <div ref={scrollerRef} className="stage long-stage">
        <div className="long-empty-card">
          <div className="long-empty-icon">
            <ImagePlus size={26} />
          </div>
          <h3>长拼图 · 纵向长图与横向长卷</h3>
          <p>支持多图拖拽排序、无痕交叉过渡或留白圆角拼接、一键打包切片 ZIP</p>
          <button
            type="button"
            className="btn btn-primary stage-empty-btn"
            onClick={() => document.getElementById('long-file')?.click()}
          >
            <ImagePlus size={16} />
            {t('longUpload')}
          </button>
          <span className="long-empty-sub">支持全页任意处拖放，或按 Ctrl+V 直接粘贴图片</span>
        </div>
      </div>
    )
  }

  return (
    <div
      ref={scrollerRef}
      className={`stage long-stage${isHorizontal ? ' is-horizontal' : ''}`}
      onScroll={handleScroll}
    >
      <div className={isHorizontal ? 'long-horizontal-scroll' : 'long-vertical-wrap'}>
        <canvas
          ref={canvasRef}
          className={`long-preview${isHorizontal ? ' is-horizontal' : ''}`}
          style={{
            width: isHorizontal ? `${drawSize.drawW}px` : '100%',
            height: isHorizontal ? `${drawSize.drawH}px` : 'auto',
            cursor: selectedTextId ? 'grab' : 'default',
            touchAction: isHorizontal ? 'pan-x' : 'pan-y',
          }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onDoubleClick={onDoubleClick}
          onContextMenu={(e) => e.preventDefault()}
        />
      </div>
      <div className="long-stage-bar">
        <span>
          {isHorizontal ? '横向长卷' : '纵向长图'}：{layout.width} × {layout.height} px
        </span>
        <span className="long-stage-hint">{t('longTextDragHint')}</span>
        <button type="button" className="btn btn-ghost" onClick={() => document.getElementById('long-file')?.click()}>
          <Upload size={14} />
          {t('longUpload')}
        </button>
      </div>
    </div>
  )
}
