/**
 * 8 控点裁剪框纯数学引擎（坐标系 0-100%，支持自由缩放与按原图宽高比锁定）
 * 以及基于 DPI 的物理打印尺寸换算工具。
 */

export type CropHandle = 'move' | 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w'

export interface CropPctRect {
  x: number
  y: number
  w: number
  h: number
}

const MIN_PCT = 8

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v))
}

/**
 * 基于 pointerDown 捕获的 initial 矩形与本次指针位移百分比 (dxPct, dyPct) 计算新的裁剪矩形。
 * @param targetAspect 锁定目标像素宽高比（如 1、4/3、16/9），null 表示自由比例
 * @param imgAspect 原图像素宽高比 (origWidth / origHeight)，用于将目标像素比换算到百分比坐标系
 */
export function resizeCropPctRect(
  initial: CropPctRect,
  handle: CropHandle,
  dxPct: number,
  dyPct: number,
  targetAspect: number | null,
  imgAspect: number | null,
): CropPctRect {
  if (handle === 'move') {
    return {
      x: Math.round(clamp(initial.x + dxPct, 0, 100 - initial.w)),
      y: Math.round(clamp(initial.y + dyPct, 0, 100 - initial.h)),
      w: initial.w,
      h: initial.h,
    }
  }

  // 百分比坐标系下的目标宽高比：pctW / pctH = targetAspect / imgAspect
  const pctAspect =
    targetAspect && targetAspect > 0 && imgAspect && imgAspect > 0
      ? targetAspect / imgAspect
      : targetAspect && targetAspect > 0
        ? targetAspect
        : null

  const x1Init = initial.x
  const y1Init = initial.y
  const x2Init = initial.x + initial.w
  const y2Init = initial.y + initial.h

  let x1 = x1Init
  let y1 = y1Init
  let x2 = x2Init
  let y2 = y2Init

  if (handle.includes('w')) x1 = clamp(x1Init + dxPct, 0, x2Init - MIN_PCT)
  if (handle.includes('e')) x2 = clamp(x2Init + dxPct, x1Init + MIN_PCT, 100)
  if (handle.includes('n')) y1 = clamp(y1Init + dyPct, 0, y2Init - MIN_PCT)
  if (handle.includes('s')) y2 = clamp(y2Init + dyPct, y1Init + MIN_PCT, 100)

  let w = x2 - x1
  let h = y2 - y1

  if (pctAspect !== null) {
    const anchorRight = handle.includes('w') && !handle.includes('e')
    const anchorBottom = handle.includes('n') && !handle.includes('s')
    const isHorizontalEdge = handle === 'e' || handle === 'w'
    const isVerticalEdge = handle === 'n' || handle === 's'

    if (isVerticalEdge) {
      w = h * pctAspect
      // 垂直边居中扩展/收缩，保持视觉稳定
      const cx = (x1Init + x2Init) / 2
      x1 = cx - w / 2
      x2 = cx + w / 2
    } else if (isHorizontalEdge) {
      h = w / pctAspect
      const cy = (y1Init + y2Init) / 2
      y1 = cy - h / 2
      y2 = cy + h / 2
    } else {
      // 四角拖动：按位移占比更大的一轴驱动另一轴
      if (Math.abs(dxPct) >= Math.abs(dyPct)) {
        h = w / pctAspect
      } else {
        w = h * pctAspect
      }
      if (anchorRight) x1 = x2Init - w
      else x2 = x1Init + w
      if (anchorBottom) y1 = y2Init - h
      else y2 = y1Init + h
    }

    // 严格收敛到 [0, 100] 画布边界，并保持锁定比例不失真
    if (x1 < 0) {
      const maxW = anchorRight ? x2Init : 100
      w = Math.min(w, maxW)
      x1 = 0
      x2 = w
      h = w / pctAspect
      if (anchorBottom) y1 = y2Init - h
      else y2 = y1Init + h
    }
    if (x2 > 100) {
      const maxW = 100 - Math.max(0, x1)
      w = Math.min(w, maxW)
      x2 = 100
      x1 = 100 - w
      h = w / pctAspect
      if (anchorBottom) y1 = y2Init - h
      else y2 = y1Init + h
    }
    if (y1 < 0) {
      const maxH = anchorBottom ? y2Init : 100
      h = Math.min(h, maxH)
      y1 = 0
      y2 = h
      w = h * pctAspect
      if (anchorRight) x1 = x2Init - w
      else x2 = x1Init + w
    }
    if (y2 > 100) {
      const maxH = 100 - Math.max(0, y1)
      h = Math.min(h, maxH)
      y2 = 100
      y1 = 100 - h
      w = h * pctAspect
      if (anchorRight) x1 = x2Init - w
      else x2 = x1Init + w
    }

    // 最终兜底保护
    x1 = clamp(x1, 0, 100 - MIN_PCT)
    y1 = clamp(y1, 0, 100 - MIN_PCT)
    w = clamp(w, MIN_PCT, 100 - x1)
    h = clamp(h, MIN_PCT, 100 - y1)
  }

  return {
    x: Math.round(x1),
    y: Math.round(y1),
    w: Math.max(MIN_PCT, Math.round(w)),
    h: Math.max(MIN_PCT, Math.round(h)),
  }
}

export const CLIP_RATIO_MAP: Record<string, number | null> = {
  free: null,
  '1:1': 1,
  '4:3': 4 / 3,
  '3:4': 3 / 4,
  '16:9': 16 / 9,
  '9:16': 9 / 16,
}

export interface PrintDimensionInfo {
  widthCm: number
  heightCm: number
  label: string
  paperHint: string | null
}

const PAPER_SIZES: ReadonlyArray<{ name: string; wCm: number; hCm: number }> = [
  { name: '一寸证件照', wCm: 2.5, hCm: 3.5 },
  { name: '二寸证件照', wCm: 3.5, hCm: 4.9 },
  { name: '5 寸照片', wCm: 8.9, hCm: 12.7 },
  { name: '6 寸照片', wCm: 10.2, hCm: 15.2 },
  { name: 'A5 纸张', wCm: 14.8, hCm: 21.0 },
  { name: 'A4 纸张', wCm: 21.0, hCm: 29.7 },
  { name: 'A3 纸张', wCm: 29.7, hCm: 42.0 },
]

/** 根据像素宽高与 DPI 换算真实打印物理尺寸（cm）及常见纸张/寸照匹配提示 */
export function computePrintDimension(
  pixelW: number,
  pixelH: number,
  dpi: number,
): PrintDimensionInfo | null {
  if (!Number.isFinite(pixelW) || !Number.isFinite(pixelH) || !Number.isFinite(dpi)) return null
  if (pixelW <= 0 || pixelH <= 0 || dpi <= 0) return null
  const widthCm = (pixelW / dpi) * 2.54
  const heightCm = (pixelH / dpi) * 2.54
  const minSide = Math.min(widthCm, heightCm)
  const maxSide = Math.max(widthCm, heightCm)

  let paperHint: string | null = null
  for (const p of PAPER_SIZES) {
    const errW = Math.abs(minSide - p.wCm) / p.wCm
    const errH = Math.abs(maxSide - p.hCm) / p.hCm
    if (errW <= 0.12 && errH <= 0.12) {
      paperHint = `接近 ${p.name}`
      break
    }
  }

  return {
    widthCm,
    heightCm,
    label: `${widthCm.toFixed(1)} × ${heightCm.toFixed(1)} cm`,
    paperHint,
  }
}
