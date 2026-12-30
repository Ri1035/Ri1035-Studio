import { detectFormat } from './codecs'
import { processStaticImage, toArrayBuffer, type ProcessOutput } from './staticPipeline'
import type { TaskSpec } from './types'

export type { ProcessOutput }

/**
 * 完整主线程处理入口（含按需动态加载的 AI 抠图、GIF 管线与 HEIC 预转）。
 * 常规静态位图与 Worker 池共享同一 `processStaticImage` 实现，且不重复打包主线程专有大依赖。
 */
export async function processImage(
  buffer: ArrayBuffer,
  fileName: string,
  fileType: string,
  spec: TaskSpec,
): Promise<ProcessOutput> {
  const inputFormat = detectFormat(fileName, fileType)
  const inputBytes = new Uint8Array(buffer)

  // ── 智能抠图 / 背景替换：主线程专用（复用全站 R2 IS-Net） ──
  if (spec.mode === 'remove-bg' && spec.removeBg) {
    const { removeBackground } = await import('./removeBg')
    const blob = new Blob([buffer], { type: fileType || 'application/octet-stream' })
    const r = await removeBackground(blob, spec.removeBg)
    const out = await r.blob.arrayBuffer()
    return {
      buffer: out,
      mime: r.mime,
      meta: {
        width: r.width,
        height: r.height,
        originalWidth: r.width,
        originalHeight: r.height,
        reached: true,
        format: 'png',
      },
    }
  }

  // ── GIF 专用管线（按需动态加载 gifsicle，不进入 Worker bundle） ──
  if (
    inputFormat === 'gif' &&
    (spec.mode === 'gif' || spec.mode === 'resize' || spec.mode === 'compress' || spec.mode === 'target-size')
  ) {
    const { compressGif, compressGifToTarget, resizeGif } = await import('./gif')
    let out: Uint8Array
    let reached = true
    let note: string | undefined
    if (spec.mode === 'resize') {
      out = await resizeGif(
        inputBytes,
        spec.resize.width,
        spec.resize.height,
        spec.resize.percent,
        spec.resize.keepRatio,
      )
    } else if (spec.gif.targetBytes && (spec.mode === 'target-size' || spec.mode === 'gif')) {
      const r = await compressGifToTarget(inputBytes, spec.gif.targetBytes)
      out = r.data
      reached = r.reached
      note = r.note
    } else {
      out = await compressGif(inputBytes, spec.gif.lossy)
    }
    return {
      buffer: toArrayBuffer(out),
      mime: 'image/gif',
      meta: { width: 0, height: 0, originalWidth: 0, originalHeight: 0, reached, note, format: 'gif' },
    }
  }

  // ── HEIC/HEIF 预转（按需动态加载 heic-to，仅在主线程保留唯一一份 chunk） ──
  if (inputFormat === 'heic') {
    const { heicToJpegBlob } = await import('./heic')
    const converted = await heicToJpegBlob(new Blob([buffer], { type: fileType || 'image/heic' }))
    const convertedBuf = await converted.arrayBuffer()
    const nextName = fileName.replace(/\.(heic|heif)$/i, '.jpg')
    return processStaticImage(convertedBuf, nextName, 'image/jpeg', spec)
  }

  return processStaticImage(buffer, fileName, fileType, spec)
}
