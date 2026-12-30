import { decodeImage, detectFormat, encodeImage, optimisePng, mimeOf } from './codecs'
import { encodeWithTarget, type CompressOutcome } from './compress'
import { computeTargetSize, resizeImage } from './resize'
import { patchJpegDpi, readJpegDpi } from './dpi-jpeg'
import { patchPngDpi, readPngDpi } from './dpi-png'
import { patchDpiWithMeta } from './dpiFast'
import { cropImage } from './crop'
import { applyWatermark } from './watermark'
import { applyFilter } from './filter'
import { type ProcessMeta, type TaskSpec } from './types'

export interface ProcessOutput {
  buffer: ArrayBuffer
  mime: string
  meta: ProcessMeta
}

export function toArrayBuffer(u8: Uint8Array): ArrayBuffer {
  return u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength) as ArrayBuffer
}

/** 末端 DPI 补丁（仅 jpeg/png） */
function applyDpi(u8: Uint8Array, format: string, dpi?: number): Uint8Array {
  if (!dpi) return u8
  if (format === 'jpeg') return patchJpegDpi(u8, dpi)
  if (format === 'png') return patchPngDpi(u8, dpi)
  return u8
}

/**
 * 轻量静态位图流水线（供 Web Worker 池直接执行）。
 * 严格不包含 heic-to、gifsicle 与 ONNX 依赖，防止 Worker 构建图重复打包巨型主线程库。
 */
export async function processStaticImage(
  buffer: ArrayBuffer,
  fileName: string,
  fileType: string,
  spec: TaskSpec,
): Promise<ProcessOutput> {
  const inputFormat = detectFormat(fileName, fileType)
  const inputBytes = new Uint8Array(buffer)

  // ── 独立 DPI 模式：无损字节补丁，不解码像素 ──
  if (spec.mode === 'dpi') {
    const { out, fmt, originalDpi, dpi } = patchDpiWithMeta(inputBytes, inputFormat, spec.dpi)
    return {
      buffer: toArrayBuffer(out),
      mime: mimeOf(fmt),
      meta: {
        width: 0,
        height: 0,
        originalWidth: 0,
        originalHeight: 0,
        reached: true,
        format: fmt,
        dpi,
        originalDpi,
      },
    }
  }

  // ── 静态图主流水线：解码 → 变换 → 缩放 → 编码 → DPI ──
  const image = await decodeImage(buffer, fileType, fileName)
  const originalWidth = image.width
  const originalHeight = image.height

  // 输出格式解析：'original' 保持每张图片的原格式（heic/bmp 等回退 jpeg）
  const outputFormat =
    spec.outputFormat === 'original'
      ? inputFormat === 'png' || inputFormat === 'webp' || inputFormat === 'avif'
        ? inputFormat
        : 'jpeg'
      : spec.outputFormat
  if (outputFormat === 'gif') throw new Error('静态图片不支持输出 GIF，请选择其他格式')

  let working = image

  if (spec.mode === 'clip' && spec.clip) {
    const c = spec.clip
    const w = Math.round(working.width * c.width)
    const h = Math.round(working.height * c.height)
    const x = Math.round(working.width * c.x)
    const y = Math.round(working.height * c.y)
    working = cropImage(working, x, y, w, h)
  }
  if (spec.mode === 'watermark' && spec.watermark) {
    working = applyWatermark(working, spec.watermark)
  }
  if (spec.mode === 'filter' && spec.filter) {
    working = applyFilter(working, spec.filter)
  }

  const targetSize = computeTargetSize(working.width, working.height, spec.resize)
  if (targetSize && (targetSize.width !== working.width || targetSize.height !== working.height)) {
    working = await resizeImage(working, targetSize.width, targetSize.height)
  }

  let outcome: CompressOutcome
  const encode = (img: ImageData, q: number) => encodeImage(img, outputFormat, q)

  if (spec.compress.kind === 'target') {
    const target = spec.compress.targetBytes
    if (outputFormat === 'png') {
      let current = working
      let data = await optimisePng(current)
      let scale = 1
      let rounds = 0
      while (data.byteLength > target && rounds < 4) {
        const ratio = Math.sqrt((target / data.byteLength) * 0.9)
        const w = Math.max(16, Math.round(current.width * Math.min(0.9, ratio)))
        const h = Math.max(16, Math.round(current.height * Math.min(0.9, ratio)))
        if (w >= current.width) break
        current = await resizeImage(current, w, h)
        scale = current.width / working.width
        data = await optimisePng(current)
        rounds++
      }
      outcome = {
        data,
        reached: data.byteLength <= target,
        scale,
        width: current.width,
        height: current.height,
        note: data.byteLength <= target ? undefined : 'PNG 为无损格式，无法精确控制体积，建议改用 JPG/WebP 输出',
      }
    } else {
      outcome = await encodeWithTarget(working, target, encode, resizeImage)
    }
  } else {
    const q = spec.compress.quality
    const data = outputFormat === 'png' ? await optimisePng(working) : await encode(working, q)
    outcome = {
      data,
      reached: true,
      quality: q,
      scale: 1,
      width: working.width,
      height: working.height,
    }
  }

  const finalBytes = applyDpi(outcome.data, outputFormat, spec.dpi)
  const dpiApplied = Boolean(spec.dpi && (outputFormat === 'jpeg' || outputFormat === 'png'))
  const originalDpi = dpiApplied
    ? inputFormat === 'jpeg'
      ? readJpegDpi(inputBytes)
      : inputFormat === 'png'
        ? readPngDpi(inputBytes)
        : null
    : undefined

  return {
    buffer: toArrayBuffer(finalBytes),
    mime: mimeOf(outputFormat),
    meta: {
      width: outcome.width,
      height: outcome.height,
      originalWidth,
      originalHeight,
      reached: outcome.reached,
      note: outcome.note,
      format: outputFormat,
      ...(dpiApplied ? { dpi: spec.dpi, originalDpi } : {}),
    },
  }
}
