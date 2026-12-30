/**
 * 纯本地人声提取与纯伴奏分离双引擎：
 *  1) 零下载立体声快速分离（0 MB · FFmpeg 中置相减/增强）
 *  2) UVR MDX-Net AI 专业分离（Kim_Vocal_2.onnx · 63.7 MB · R2 按需缓存 · WebGPU 优先 / WASM 回退）
 *     一次推理同时产出「纯净人声（Vocals）」与「纯伴奏（Instrumental）」双轨无损音频。
 */
import {
  createOrtSession,
  fetchCachedBytes,
  loadOrtRuntime,
  registerAiSessionReset,
  type OrtLike,
  type OrtSessionLike,
} from '../../ai/ai-runtime.js'
import { AI_R2_VECTOR_ROOT } from '../../ai/modelHub'
import { canUseAudioAiWorker, runVocalSeparationInWorker } from './audioAiClient'
import { convertWavBlobIfNeeded, decodeMediaToPcm, encodeFloat32ToWavBlob } from './audioCodec'
import { PffftSTFT } from './pffftStft.js'

export const KIM_VOCAL_2_URL = `${AI_R2_VECTOR_ROOT}ai-audio/v1/Kim_Vocal_2.onnx`

/** UVR5 Kim_Vocal_2 官方架构超参数 */
export const KIM_VOCAL_2_CONFIG = {
  sampleRate: 44100,
  nFft: 7680,
  hopLength: 1024,
  dimF: 3072,
  segmentSize: 256,
  compensate: 1.009,
} as const

export type FastVocalTarget = 'instrumental' | 'vocals'

/** 生成零下载快速立体声分离 FFmpeg 滤镜串（纯函数，便于单测） */
export function buildFastVocalFilter(target: FastVocalTarget): string {
  if (target === 'instrumental') {
    // 立体声中置相减法：消除左右声道完全一致的居中人声，保留纯伴奏
    return 'pan=stereo|c0=c0-c1|c1=c1-c0'
  }
  // 突出中置人声、压低侧声道乐器，并裁掉超低频底鼓与极高频镲声
  return 'stereotools=mlev=1:slev=0.06,highpass=f=120,lowpass=f=9500'
}

export interface AiVocalSeparationOptions {
  /** 分块重叠比例（0.25 推荐，兼顾速度与接缝平滑） */
  overlap?: number
  /** 输出封装格式 */
  outputFormat: 'wav' | 'mp3' | 'flac'
  outputBitrate?: string
  signal?: AbortSignal
  onProgress?: (pct: number, stage: string) => void
}

export interface AiVocalSeparationResult {
  vocalsBlob: Blob
  instrumentalBlob: Blob
  backend: 'webgpu' | 'wasm'
  durationSec: number
  elapsedMs: number
}

let cachedOrt: OrtLike | null = null
let cachedSession: OrtSessionLike | null = null
let cachedBackend: 'webgpu' | 'wasm' = 'wasm'
let cachedStft: PffftSTFT | null = null

registerAiSessionReset(async () => {
  try {
    await cachedSession?.release?.()
  } catch {
    /* ignore */
  }
  cachedSession = null
  cachedOrt = null
})

function buildHannWindow(length: number): Float32Array {
  const win = new Float32Array(length)
  const denom = Math.max(1, length - (length % 2 === 0 ? 0 : 1))
  for (let i = 0; i < length; i++) {
    win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / denom)
  }
  return win
}

function peakAbs(channels: Float32Array[]): number {
  let peak = 0
  for (const ch of channels) {
    for (let i = 0; i < ch.length; i++) {
      const a = Math.abs(ch[i])
      if (a > peak) peak = a
    }
  }
  return peak
}

function clampNormalize(channels: Float32Array[], maxPeak = 0.98): Float32Array[] {
  const p = peakAbs(channels)
  if (p <= maxPeak || p === 0) return channels
  const gain = maxPeak / p
  return channels.map((ch) => {
    const out = new Float32Array(ch.length)
    for (let i = 0; i < ch.length; i++) out[i] = ch[i] * gain
    return out
  })
}

async function ensureMdxSession(
  onProgress?: (pct: number, stage: string) => void,
): Promise<{ ort: OrtLike; session: OrtSessionLike; stft: PffftSTFT; backend: 'webgpu' | 'wasm' }> {
  if (!cachedStft) {
    const stft = new PffftSTFT(
      KIM_VOCAL_2_CONFIG.nFft,
      KIM_VOCAL_2_CONFIG.hopLength,
      KIM_VOCAL_2_CONFIG.dimF,
    )
    await stft.init()
    cachedStft = stft
  }

  if (cachedOrt && cachedSession) {
    return { ort: cachedOrt, session: cachedSession, stft: cachedStft, backend: cachedBackend }
  }

  onProgress?.(4, '加载 ONNX 运行时（优先 WebGPU 加速）…')
  const { ort, hasWebGpu } = await loadOrtRuntime({
    preferWebGpu: true,
    onProgress: (p, msg) => onProgress?.(Math.min(10, p), msg),
  })

  onProgress?.(10, '检查 UVR Kim_Vocal_2 模型缓存…')
  const { bytes, fromCache } = await fetchCachedBytes(
    KIM_VOCAL_2_URL,
    'application/octet-stream',
    (loaded, total, cached) => {
      if (cached) {
        onProgress?.(28, '已命中本地缓存，正在编译推理图…')
      } else if (total > 0) {
        const pct = 10 + Math.round((loaded / total) * 20)
        const mb = (loaded / (1024 * 1024)).toFixed(1)
        const totalMb = (total / (1024 * 1024)).toFixed(1)
        onProgress?.(pct, `首次按需下载 Kim_Vocal_2 模型 (${mb} / ${totalMb} MB)…`)
      }
    },
  )
  if (!fromCache) {
    onProgress?.(31, '模型已缓存至本地，正在创建推理会话…')
  }

  const { session, backend } = await createOrtSession(ort, bytes, {
    preferWebGpu: true,
    hasWebGpu,
    graphOptimizationLevel: 'all',
  })

  cachedOrt = ort
  cachedSession = session
  cachedBackend = backend
  return { ort, session, stft: cachedStft, backend }
}

/**
 * 使用 UVR MDX-Net（Kim_Vocal_2.onnx）纯本地分离人声与纯伴奏双轨。
 */
export async function runAiVocalSeparation(
  file: File,
  options: AiVocalSeparationOptions,
): Promise<AiVocalSeparationResult> {
  const startTime = performance.now()
  const { overlap = 0.25, outputFormat, outputBitrate = '192k', signal, onProgress } = options

  const checkAbort = () => {
    if (signal?.aborted) throw new Error('已取消处理')
  }

  onProgress?.(4, '解码并重采样至 44.1 kHz 立体声…')
  const decoded = await decodeMediaToPcm(file, KIM_VOCAL_2_CONFIG.sampleRate, 2, (msg) =>
    onProgress?.(6, msg),
  )
  checkAbort()

  const rawChannels = decoded.channels
  const numSamples = rawChannels[0]?.length ?? 0
  if (numSamples === 0) throw new Error('音频轨道为空，无法分离')

  const stereoInput: [Float32Array, Float32Array] = [rawChannels[0], rawChannels[1] ?? rawChannels[0]]
  let safeVocals: Float32Array[]
  let safeInst: Float32Array[]
  let backend: 'webgpu' | 'wasm'

  if (canUseAudioAiWorker()) {
    try {
      const workerRes = await runVocalSeparationInWorker(stereoInput, {
        overlap,
        signal,
        onProgress,
      })
      safeVocals = workerRes.vocals
      safeInst = workerRes.instrumental
      backend = workerRes.backend
    } catch (err) {
      if (err instanceof Error && err.message === 'WORKER_UNAVAILABLE') {
        const fallbackRes = await runVocalSeparationOnMainThread(stereoInput, {
          overlap,
          signal,
          onProgress,
        })
        safeVocals = fallbackRes.vocals
        safeInst = fallbackRes.instrumental
        backend = fallbackRes.backend
      } else {
        throw err
      }
    }
  } else {
    const fallbackRes = await runVocalSeparationOnMainThread(stereoInput, {
      overlap,
      signal,
      onProgress,
    })
    safeVocals = fallbackRes.vocals
    safeInst = fallbackRes.instrumental
    backend = fallbackRes.backend
  }

  checkAbort()
  onProgress?.(92, outputFormat === 'wav' ? '封装双轨无损 WAV…' : `编码输出双轨 ${outputFormat.toUpperCase()}…`)
  const vocalsWav = encodeFloat32ToWavBlob(safeVocals, KIM_VOCAL_2_CONFIG.sampleRate)
  const instWav = encodeFloat32ToWavBlob(safeInst, KIM_VOCAL_2_CONFIG.sampleRate)

  const [vocalsBlob, instrumentalBlob] = await Promise.all([
    convertWavBlobIfNeeded(vocalsWav, outputFormat, outputBitrate),
    convertWavBlobIfNeeded(instWav, outputFormat, outputBitrate),
  ])

  onProgress?.(100, '人声与伴奏分离完成')

  return {
    vocalsBlob,
    instrumentalBlob,
    backend,
    durationSec: numSamples / KIM_VOCAL_2_CONFIG.sampleRate,
    elapsedMs: Math.round(performance.now() - startTime),
  }
}

async function runVocalSeparationOnMainThread(
  rawChannels: [Float32Array, Float32Array],
  opts: {
    overlap: number
    signal?: AbortSignal
    onProgress?: (pct: number, stage: string) => void
  },
): Promise<{ vocals: Float32Array[]; instrumental: Float32Array[]; backend: 'webgpu' | 'wasm' }> {
  const { overlap, signal, onProgress } = opts
  const checkAbort = () => {
    if (signal?.aborted) throw new Error('已取消处理')
  }

  const { ort, session, stft, backend } = await ensureMdxSession(onProgress)
  checkAbort()

  const numSamples = rawChannels[0].length
  const peak = peakAbs(rawChannels)
  const normGain = peak > 0.9 ? 0.9 / peak : 1
  const mixNorm: [Float32Array, Float32Array] = [
    new Float32Array(numSamples),
    new Float32Array(numSamples),
  ]
  for (let ch = 0; ch < 2; ch++) {
    const src = rawChannels[ch]
    const dst = mixNorm[ch]
    for (let i = 0; i < numSamples; i++) dst[i] = src[i] * normGain
  }

  const { nFft, hopLength, dimF, segmentSize, compensate } = KIM_VOCAL_2_CONFIG
  const trim = Math.floor(nFft / 2)
  const chunkSize = hopLength * (segmentSize - 1)
  const genSize = chunkSize - 2 * trim
  const padRight = genSize + trim - (numSamples % genSize)
  const paddedLen = trim + numSamples + padRight

  const padded = new Float32Array(2 * paddedLen)
  padded.set(mixNorm[0], trim)
  padded.set(mixNorm[1], paddedLen + trim)

  const step = Math.max(hopLength, Math.floor((1 - overlap) * chunkSize))
  const effectiveLen = Math.max(0, paddedLen - chunkSize)
  const totalChunks = effectiveLen > 0 ? Math.floor(effectiveLen / step) + 1 : 1

  const accL = new Float32Array(paddedLen)
  const accR = new Float32Array(paddedLen)
  const weightSum = new Float32Array(paddedLen)
  const hannChunk = buildHannWindow(chunkSize)
  const chunkBuf = new Float32Array(2 * chunkSize)

  const inputName = session.inputNames[0] || 'input'
  const outputName = session.outputNames[0] || 'output'
  const backendLabel = backend === 'webgpu' ? 'WebGPU 硬件加速' : 'WASM SIMD'

  let chunkIdx = 0
  for (let start = 0; start <= effectiveLen && start < paddedLen; start += step) {
    checkAbort()
    const actualLen = Math.min(chunkSize, paddedLen - start)
    if (actualLen < nFft) break

    chunkBuf.fill(0)
    chunkBuf.set(padded.subarray(start, start + actualLen), 0)
    chunkBuf.set(padded.subarray(paddedLen + start, paddedLen + start + actualLen), chunkSize)

    const spec = stft.forward(chunkBuf, 1, chunkSize)
    const inputTensor = new ort.Tensor('float32', spec, [1, 4, dimF, segmentSize])
    const outMap = await session.run({ [inputName]: inputTensor })
    const outData = outMap[outputName].data
    const wave = stft.inverse(outData, 1)

    for (let i = 0; i < actualLen; i++) {
      const w = hannChunk[i]
      accL[start + i] += wave[i] * w
      accR[start + i] += wave[chunkSize + i] * w
      weightSum[start + i] += w
    }

    chunkIdx++
    const frac = Math.min(1, chunkIdx / totalChunks)
    onProgress?.(
      38 + Math.round(frac * 52),
      `${backendLabel} 分离中（分段 ${chunkIdx}/${totalChunks}）…`,
    )
    await new Promise<void>((r) => setTimeout(r, 0))
  }

  checkAbort()
  const vocalsL = new Float32Array(numSamples)
  const vocalsR = new Float32Array(numSamples)
  const instL = new Float32Array(numSamples)
  const instR = new Float32Array(numSamples)
  const invGain = 1 / normGain

  for (let i = 0; i < numSamples; i++) {
    const denom = weightSum[trim + i] + 1e-8
    const vL = accL[trim + i] / denom
    const vR = accR[trim + i] / denom
    vocalsL[i] = vL * invGain
    vocalsR[i] = vR * invGain
    instL[i] = (mixNorm[0][i] - vL * compensate) * invGain
    instR[i] = (mixNorm[1][i] - vR * compensate) * invGain
  }

  return {
    vocals: clampNormalize([vocalsL, vocalsR]),
    instrumental: clampNormalize([instL, instR]),
    backend,
  }
}
