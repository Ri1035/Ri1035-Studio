import JSZip from 'jszip'
import type { ExportFormat, PhotoItem, TextItem, WatermarkConfig } from '../types'
import { drawGradientFill, drawText, drawWatermark, roundRectPath } from './render'

export const LONG_FORMAT_MIME: Record<ExportFormat, string> = {
  png: 'image/png',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
}

/**
 * 长拼图渲染引擎（电商详情页 / 公众号长图 / 横向长卷）
 * ------------------------------------------------------------------
 * 支持纵向堆叠与横向长卷两种方向：
 *  - 纵向：固定画布宽度，按顺序从上到下拼接；
 *  - 横向：固定画布高度，按顺序从左到右拼接；
 *  - 间距为 0 时可开启「模糊边缘」做交叉渐隐过渡；间距 > 0 时呈现卡片留白与圆角。
 * 预览与导出共用 drawLongCollage，所见即所得。
 */

/** 长图常用基准尺寸：淘宝/天猫详情页 750px，公众号正文 1080px */
export const LONG_WIDTH_PRESETS = [720, 750, 800, 1080, 1200]

export const MIN_LONG_WIDTH = 320
export const MAX_LONG_WIDTH = 4096

/** 长图切片导出：每段默认最高高度/宽度（px） */
export const LONG_SLICE_HEIGHT = 5000

export type LongDirection = 'vertical' | 'horizontal'

/** 长拼图样式 */
export interface LongStyle {
  /** 拼接方向：vertical 纵向长图 / horizontal 横向长卷 */
  direction: LongDirection
  /** 画布基准尺寸（px）：纵向为画布宽度，横向为画布高度 */
  width: number
  /** 交界「模糊边缘」重叠像素（设计 px，相对 style.width）；gap > 0 时自动禁用 */
  feather: number
  /** 图片间距（设计 px，0 = 无缝/可启用模糊过渡） */
  gap: number
  /** 画布外边距（设计 px） */
  margin: number
  /** 图片圆角（设计 px） */
  radius: number
  /** 背景色 */
  background: string
  /** 背景类型：纯色 / 渐变 */
  bgType?: 'solid' | 'gradient'
  /** 渐变预设 id */
  bgGradient?: string
  /** 是否透明背景（导出 PNG/WebP 有效） */
  transparent: boolean
  /** 顶部标题文字（空 = 不显示） */
  title: string
  /** 标题颜色 */
  titleColor: string
  /** 标题字号（px，相对 style.width） */
  titleSize: number
}

/** 长拼图渲染场景 */
export interface LongScene {
  /** 按堆叠顺序排列的图片 */
  photos: PhotoItem[]
  style: LongStyle
  /** 附加文字图层（可多条，x/y 用 0~1 相对总尺寸） */
  texts?: TextItem[]
  /** 水印配置（叠加最上层） */
  watermark?: WatermarkConfig
  /** 图片水印用的图片 */
  watermarkImage?: HTMLImageElement | null
}

export function defaultLongStyle(): LongStyle {
  return {
    direction: 'vertical',
    width: 750,
    feather: 0,
    gap: 0,
    margin: 0,
    radius: 0,
    background: '#ffffff',
    bgType: 'solid',
    bgGradient: 'sky-sakura',
    transparent: false,
    title: '',
    titleColor: '#111827',
    titleSize: 48,
  }
}

export interface LongCell {
  /** 指向 photos 的索引 */
  index: number
  x: number
  y: number
  w: number
  h: number
}

export interface LongLayout {
  width: number
  height: number
  cells: LongCell[]
}

/**
 * 计算长图排版：
 * - 纵向：targetSize = 画布宽，每张图等比缩放到内宽，纵向依次堆叠；
 * - 横向：targetSize = 画布高，每张图等比缩放到内高，横向依次排布；
 * - 当 gap === 0 时相邻两图可重叠 feather 做柔和过渡；gap > 0 时按间距留白。
 */
export function layoutLong(photos: PhotoItem[], style: LongStyle, targetSize: number): LongLayout {
  const dir: LongDirection = style.direction ?? 'vertical'
  const base = Math.max(1, Math.round(targetSize))
  const scale = base / Math.max(1, style.width)
  const margin = Math.max(0, (style.margin ?? 0) * scale)
  const gap = Math.max(0, (style.gap ?? 0) * scale)
  const feather = gap > 0 ? 0 : Math.max(0, (style.feather ?? 0) * scale)
  const n = photos.length

  if (dir === 'horizontal') {
    const height = base
    const innerH = Math.max(1, height - margin * 2)
    const cells: LongCell[] = []
    let x = margin
    for (let i = 0; i < n; i++) {
      const p = photos[i]
      const ratio = p.width / Math.max(1, p.height)
      const w = Math.max(1, ratio * innerH)
      cells.push({ index: i, x, y: margin, w, h: innerH })
      x += w
      if (i < n - 1) {
        x += gap > 0 ? gap : -Math.min(feather, w * 0.45)
      }
    }
    const width = n === 0 ? base : Math.max(1, Math.round(x + margin))
    return { width, height, cells }
  }

  const width = base
  const innerW = Math.max(1, width - margin * 2)
  const cells: LongCell[] = []
  let y = margin
  for (let i = 0; i < n; i++) {
    const p = photos[i]
    const ratio = p.height / Math.max(1, p.width)
    const h = Math.max(1, ratio * innerW)
    cells.push({ index: i, x: margin, y, w: innerW, h })
    y += h
    if (i < n - 1) {
      y += gap > 0 ? gap : -Math.min(feather, h * 0.45)
    }
  }
  const height = n === 0 ? base : Math.max(1, Math.round(y + margin))
  return { width, height, cells }
}

/**
 * 把单张图片以 cover 方式画进 rect，支持圆角裁切与纵向/横向边缘 alpha 渐变过渡。
 */
function paintCell(
  ctx: CanvasRenderingContext2D,
  photo: PhotoItem,
  rect: LongCell,
  direction: LongDirection,
  feather: number,
  radius: number,
  fadeStart: boolean,
  fadeEnd: boolean,
): void {
  const w = Math.max(1, Math.round(rect.w))
  const h = Math.max(1, Math.round(rect.h))
  const iw = photo.width
  const ih = photo.height
  if (iw <= 0 || ih <= 0) return

  const scale = Math.max(w / iw, h / ih)
  const dw = iw * scale
  const dh = ih * scale

  const needFeather = (fadeStart || fadeEnd) && feather > 0
  if (!needFeather) {
    ctx.save()
    roundRectPath(ctx, rect.x, rect.y, rect.w, rect.h, radius)
    ctx.clip()
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(photo.source, rect.x + (rect.w - dw) / 2, rect.y + (rect.h - dh) / 2, dw, dh)
    ctx.restore()
    return
  }

  const tmp = document.createElement('canvas')
  tmp.width = w
  tmp.height = h
  const tctx = tmp.getContext('2d')
  if (!tctx) return

  tctx.save()
  if (radius > 0) {
    roundRectPath(tctx, 0, 0, w, h, radius)
    tctx.clip()
  }
  tctx.imageSmoothingEnabled = true
  tctx.imageSmoothingQuality = 'high'
  tctx.drawImage(photo.source, (w - dw) / 2, (h - dh) / 2, dw, dh)
  tctx.restore()

  const axisLen = direction === 'horizontal' ? w : h
  const f = Math.min(feather, axisLen * 0.49)
  tctx.globalCompositeOperation = 'destination-in'
  const grad =
    direction === 'horizontal'
      ? tctx.createLinearGradient(0, 0, w, 0)
      : tctx.createLinearGradient(0, 0, 0, h)
  if (fadeStart) {
    grad.addColorStop(0, 'rgba(0,0,0,0)')
    grad.addColorStop(Math.min(1, f / axisLen), 'rgba(0,0,0,1)')
  } else {
    grad.addColorStop(0, 'rgba(0,0,0,1)')
  }
  if (fadeEnd) {
    grad.addColorStop(Math.max(0, 1 - f / axisLen), 'rgba(0,0,0,1)')
    grad.addColorStop(1, 'rgba(0,0,0,0)')
  } else {
    grad.addColorStop(1, 'rgba(0,0,0,1)')
  }
  tctx.fillStyle = grad
  tctx.fillRect(0, 0, w, h)

  ctx.drawImage(tmp, Math.round(rect.x), Math.round(rect.y))
}

function drawCheckerboard(ctx: CanvasRenderingContext2D, width: number, height: number, cell = 16): void {
  ctx.save()
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, width, height)
  ctx.fillStyle = '#e9edf2'
  for (let y = 0; y < height; y += cell) {
    for (let x = 0; x < width; x += cell) {
      if (((x / cell) | 0) % 2 === ((y / cell) | 0) % 2) continue
      ctx.fillRect(x, y, cell, cell)
    }
  }
  ctx.restore()
}

/** 顶部标题：居中加粗文字 */
function drawTitle(ctx: CanvasRenderingContext2D, style: LongStyle, width: number, height: number): void {
  const title = style.title
  if (!title) return
  const baseAxis = style.direction === 'horizontal' ? height : width
  const fontSize = Math.max(10, (style.titleSize * baseAxis) / Math.max(1, style.width))
  const y = Math.max(20, Math.min(height * 0.06, fontSize * 1.1)) + fontSize / 2

  ctx.save()
  ctx.font = `700 ${fontSize}px system-ui, -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = style.titleColor
  ctx.fillText(title, width / 2, y)
  ctx.restore()
}

export interface LongDrawOptions {
  /** 透明背景下的棋盘格（仅预览） */
  checkerboard?: boolean
  /** 绘制图层范围：full / base / overlay */
  layers?: 'full' | 'base' | 'overlay'
}

/**
 * 把整张长图画到画布上，返回画布像素尺寸。
 * @param targetSize 目标基准边尺寸（纵向=画布宽度，横向=画布高度）
 */
export function drawLongCollage(
  ctx: CanvasRenderingContext2D,
  scene: LongScene,
  targetSize: number,
  options: LongDrawOptions = {},
): { width: number; height: number } {
  const dir: LongDirection = scene.style.direction ?? 'vertical'
  const layout = layoutLong(scene.photos, scene.style, targetSize)
  const { width, height } = layout
  const scale = targetSize / Math.max(1, scene.style.width)
  const gap = Math.max(0, (scene.style.gap ?? 0) * scale)
  const feather = gap > 0 ? 0 : Math.max(0, (scene.style.feather ?? 0) * scale)
  const radius = Math.max(0, (scene.style.radius ?? 0) * scale)
  const mode = options.layers ?? 'full'

  ctx.save()

  if (mode !== 'overlay') {
    ctx.clearRect(0, 0, width, height)

    const opaque = !scene.style.transparent
    if (opaque) {
      if (scene.style.bgType === 'gradient') {
        drawGradientFill(ctx, scene.style.bgGradient, width, height)
      } else {
        ctx.fillStyle = scene.style.background
        ctx.fillRect(0, 0, width, height)
      }
    } else if (options.checkerboard) {
      drawCheckerboard(ctx, width, height)
    }

    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'

    if (scene.photos.length > 0) {
      for (let i = 0; i < layout.cells.length; i++) {
        const cell = layout.cells[i]
        paintCell(
          ctx,
          scene.photos[cell.index],
          cell,
          dir,
          feather,
          radius,
          i > 0,
          i < layout.cells.length - 1,
        )
      }
    }

    drawTitle(ctx, scene.style, width, height)
  }

  if (mode !== 'base') {
    if (scene.texts) {
      for (const text of scene.texts) {
        drawText(ctx, text, width, height)
      }
    }

    if (scene.watermark) {
      drawWatermark(ctx, scene.watermark, scene.watermarkImage ?? null, width, height)
    }
  }

  ctx.restore()
  return { width, height }
}

export interface LongExportOptions {
  format: ExportFormat
  quality: number
  /** 导出基准尺寸（纵向=宽，横向=高） */
  width: number
  /** 是否切片导出 */
  slice: boolean
  /** 切片每段上限（px） */
  segment?: number
  /** 切片超 1 段时是否自动打包 ZIP */
  zipSlices?: boolean
}

export interface LongExportPart {
  blob: Blob
  width: number
  height: number
  part: number
  total: number
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('导出失败：浏览器无法生成图片'))),
      mime,
      quality,
    )
  })
}

/**
 * 渲染并导出长图（兼容纵向切片与横向切片）。
 */
export async function exportLongImage(
  scene: LongScene,
  options: LongExportOptions,
): Promise<LongExportPart[]> {
  const mime = LONG_FORMAT_MIME[options.format]
  const effective: LongScene =
    options.format === 'jpeg' && scene.style.transparent
      ? { ...scene, style: { ...scene.style, transparent: false } }
      : scene

  const dir: LongDirection = effective.style.direction ?? 'vertical'
  const layout = layoutLong(effective.photos, effective.style, options.width)
  const canvas = document.createElement('canvas')
  canvas.width = layout.width
  canvas.height = layout.height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('当前浏览器不支持 Canvas 2D')
  drawLongCollage(ctx, effective, options.width)

  const seg = Math.max(1, Math.round(options.segment ?? LONG_SLICE_HEIGHT))
  const totalMainAxis = dir === 'horizontal' ? layout.width : layout.height
  const shouldSlice = options.slice && totalMainAxis > seg

  if (!shouldSlice) {
    const blob = await canvasToBlob(canvas, mime, options.quality)
    return [{ blob, width: layout.width, height: layout.height, part: 1, total: 1 }]
  }

  const parts: LongExportPart[] = []
  const total = Math.ceil(totalMainAxis / seg)
  for (let i = 0; i < total; i++) {
    const sub = document.createElement('canvas')
    if (dir === 'horizontal') {
      const sw = Math.min(seg, layout.width - i * seg)
      sub.width = sw
      sub.height = layout.height
      const sctx = sub.getContext('2d')
      if (!sctx) continue
      sctx.drawImage(canvas, -i * seg, 0)
      const blob = await canvasToBlob(sub, mime, options.quality)
      parts.push({ blob, width: sw, height: layout.height, part: i + 1, total })
    } else {
      const sh = Math.min(seg, layout.height - i * seg)
      sub.width = layout.width
      sub.height = sh
      const sctx = sub.getContext('2d')
      if (!sctx) continue
      sctx.drawImage(canvas, 0, -i * seg)
      const blob = await canvasToBlob(sub, mime, options.quality)
      parts.push({ blob, width: layout.width, height: sh, part: i + 1, total })
    }
  }
  return parts
}

/** 将多段切片无损打包为单个 ZIP 文件，避免多文件下载被浏览器拦截 */
export async function zipLongParts(
  parts: LongExportPart[],
  baseName: string,
  ext: string,
): Promise<Blob> {
  const zip = new JSZip()
  parts.forEach((part) => {
    const indexStr = String(part.part).padStart(2, '0')
    zip.file(`${baseName}_p${indexStr}of${part.total}.${ext}`, part.blob, { compression: 'STORE' })
  })
  return zip.generateAsync({ type: 'blob', compression: 'STORE' })
}
