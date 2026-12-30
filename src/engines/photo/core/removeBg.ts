import type { RemoveBgSpec } from './types'

export interface RemoveBgResult {
  blob: Blob
  mime: string
  width: number
  height: number
}

export type BgProgress = (label: string, pct?: number) => void

async function blobToImageData(blob: Blob): Promise<ImageData> {
  const bitmap = await createImageBitmap(blob)
  try {
    const canvas = document.createElement('canvas')
    canvas.width = bitmap.width
    canvas.height = bitmap.height
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) throw new Error('无法创建 2D 上下文')
    ctx.drawImage(bitmap, 0, 0)
    return ctx.getImageData(0, 0, canvas.width, canvas.height)
  } finally {
    bitmap.close()
  }
}

function imageDataToCanvas(data: ImageData): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = data.width
  canvas.height = data.height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('无法创建 2D 上下文')
  ctx.putImageData(data, 0, 0)
  return canvas
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG 导出失败'))), 'image/png')
  })
}

/**
 * 全站统一智能抠图 / 背景替换。
 * 复用自建 Cloudflare R2 托管的 IS-Net INT8（Apache-2.0，42.4 MB）与浏览器本地 Cache Storage，
 * 与矢量「去背景」「图标生成」共享同一份模型缓存，零重复下载、纯本地推理。
 */
export async function removeBackground(
  blob: Blob,
  spec: RemoveBgSpec,
  onProgress?: BgProgress,
): Promise<RemoveBgResult> {
  onProgress?.('解码原图像素', 6)
  const srcData = await blobToImageData(blob)
  const { removeBackgroundAi } = await import('../../ai/ai-matte.js')
  const aiRes = await removeBackgroundAi(srcData, {
    onProgress: (pct, label) => onProgress?.(label, pct),
  })

  const cutoutCanvas = imageDataToCanvas(aiRes.imageData)
  if (spec.action === 'cutout') {
    onProgress?.('编码透明 PNG', 96)
    const outBlob = await canvasToPngBlob(cutoutCanvas)
    return {
      blob: outBlob,
      mime: 'image/png',
      width: aiRes.imageData.width,
      height: aiRes.imageData.height,
    }
  }

  onProgress?.('合成自定义背景', 95)
  return composeBackground(cutoutCanvas, spec)
}

/** 抠图结果与纯色/渐变背景合成 */
async function composeBackground(
  cutoutCanvas: HTMLCanvasElement,
  spec: RemoveBgSpec,
): Promise<RemoveBgResult> {
  const canvas = document.createElement('canvas')
  canvas.width = cutoutCanvas.width
  canvas.height = cutoutCanvas.height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('无法创建 2D 上下文')

  if (spec.bgGradient) {
    const [c1, c2] = spec.bgGradient
    const grad =
      spec.bgDirection === 'horizontal'
        ? ctx.createLinearGradient(0, 0, canvas.width, 0)
        : ctx.createLinearGradient(0, 0, 0, canvas.height)
    grad.addColorStop(0, c1)
    grad.addColorStop(1, c2)
    ctx.fillStyle = grad
  } else {
    ctx.fillStyle = spec.bgColor || '#ffffff'
  }
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(cutoutCanvas, 0, 0)

  const out = await canvasToPngBlob(canvas)
  return {
    blob: out,
    mime: 'image/png',
    width: canvas.width,
    height: canvas.height,
  }
}
