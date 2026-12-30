/**
 * 纯本地音频降噪双引擎：
 *  1) 极速频谱降噪（0 MB · FFmpeg afftdn + 高低通与人声动态响度均衡）
 *  2) DeepFilterNet3 AI 深度降噪（32.6 MB Rust WASM SIMD · 48kHz 全频带 · R2 按需缓存）
 */
import { fetchCachedBytes, registerAiSessionReset } from '../../ai/ai-runtime.js'
import { AI_R2_VECTOR_ROOT } from '../../ai/modelHub'
import { canUseAudioAiWorker, runDeepFilterInWorker } from './audioAiClient'
import { convertWavBlobIfNeeded, decodeMediaToPcm, encodeFloat32ToWavBlob } from './audioCodec'

/** 超过 5 分钟的长音频触发后台线程与分段建议提示 */
export const LONG_AUDIO_THRESHOLD_SEC = 300

export function isLongAudioDuration(durationSec: number | null | undefined): boolean {
  return typeof durationSec === 'number' && Number.isFinite(durationSec) && durationSec >= LONG_AUDIO_THRESHOLD_SEC
}

export function formatAudioDurationMinutes(durationSec: number): string {
  const safe = Math.max(0, Math.round(durationSec))
  const min = Math.floor(safe / 60)
  const sec = safe % 60
  if (min <= 0) return `${sec} 秒`
  return sec > 0 ? `${min} 分 ${sec} 秒` : `${min} 分钟`
}

export type FastDenoisePresetId = 'speech' | 'hum' | 'wind' | 'mild'

export interface FastDenoiseOptions {
  preset: FastDenoisePresetId
  noiseReductionDb: number
  voiceBoost: boolean
}

export interface DeepFilterOptions {
  /** 最大噪声衰减上限（dB，常用 20~100，越大越干净） */
  attenuationLimit: number
  /** 后置精细清噪系数（0 = 关闭，0.02 = 轻度，0.05 = 强力） */
  postFilterBeta: number
  /** 输出封装格式 */
  outputFormat: 'wav' | 'mp3' | 'flac'
  outputBitrate?: string
  signal?: AbortSignal
  onProgress?: (pct: number, stage: string) => void
}

export const DFN3_WASM_URL = `${AI_R2_VECTOR_ROOT}ai-audio/v1/deepfilternet3-simd.wasm`

/** 生成 FFmpeg 零下载频谱降噪滤镜串（纯函数，便于单测验证） */
export function buildFastDenoiseFilter(opts: FastDenoiseOptions): string {
  const nr = Math.min(40, Math.max(6, Math.round(opts.noiseReductionDb)))
  const filters: string[] = []

  if (opts.preset === 'wind') {
    filters.push('highpass=f=140', 'lowpass=f=10000')
  } else if (opts.preset === 'hum') {
    filters.push('highpass=f=100')
  } else if (opts.preset === 'speech') {
    filters.push('highpass=f=85', 'lowpass=f=12500')
  } else {
    filters.push('highpass=f=60')
  }

  const nf = opts.preset === 'mild' ? -44 : opts.preset === 'hum' ? -34 : -38
  filters.push(`afftdn=nr=${nr}:nf=${nf}:tn=1`)

  if (opts.voiceBoost) {
    filters.push('dynaudnorm=f=150:g=15:p=0.9')
  }

  return filters.join(',')
}

/* ── DeepFilterNet3 WASM SIMD 最小绑定胶水（适配 @lofcz/deepfilternet-web 0.1.0, MIT/Apache-2.0） ── */

interface DfnWasmExports {
  memory: WebAssembly.Memory
  __wbindgen_externrefs: WebAssembly.Table
  __wbindgen_start: () => void
  __wbindgen_malloc_command_export: (size: number, align: number) => number
  __externref_table_alloc_command_export: () => number
  __wbindgen_exn_store_command_export: (idx: number) => void
  df_create_default: (attenLim: number) => number
  df_free: (st: number) => void
  df_get_frame_length: (st: number) => number
  df_process_frame: (st: number, ptr: number, len: number) => Float32Array
  df_set_atten_lim: (st: number, limDb: number) => void
  df_set_post_filter_beta: (st: number, beta: number) => void
}

let dfnExports: DfnWasmExports | null = null
let dfnInitPromise: Promise<DfnWasmExports> | null = null

registerAiSessionReset(() => {
  dfnExports = null
  dfnInitPromise = null
})

async function ensureDfnWasm(onProgress?: (pct: number, stage: string) => void): Promise<DfnWasmExports> {
  if (dfnExports) return dfnExports
  if (dfnInitPromise) return dfnInitPromise

  dfnInitPromise = (async () => {
    onProgress?.(4, '检查 DeepFilterNet3 模型缓存…')
    const { bytes, fromCache } = await fetchCachedBytes(
      DFN3_WASM_URL,
      'application/wasm',
      (loaded, total, cached) => {
        if (cached) {
          onProgress?.(22, '已命中本地缓存，正在初始化 WASM 引擎…')
        } else if (total > 0) {
          const pct = 5 + Math.round((loaded / total) * 20)
          const mb = (loaded / (1024 * 1024)).toFixed(1)
          const totalMb = (total / (1024 * 1024)).toFixed(1)
          onProgress?.(pct, `首次按需下载 DeepFilterNet3 (${mb} / ${totalMb} MB)…`)
        }
      },
    )
    if (!fromCache) {
      onProgress?.(26, '模型已缓存至本地，正在编译 WASM SIMD…')
    }

    let wasm: DfnWasmExports | null = null
    const textDecoder = new TextDecoder('utf-8', { ignoreBOM: true, fatal: true })

    const getU8 = () => new Uint8Array(wasm!.memory.buffer)
    const getF32 = () => new Float32Array(wasm!.memory.buffer)

    const imports = {
      './df_bg.js': {
        __wbg___wbindgen_throw_6b64449b9b9ed33c(ptr: number, len: number) {
          throw new Error(textDecoder.decode(getU8().subarray(ptr >>> 0, (ptr >>> 0) + len)))
        },
        __wbg_getRandomValues_cc7f052a444bb2ce(arg0: number, arg1: number) {
          try {
            globalThis.crypto.getRandomValues(getU8().subarray(arg0 >>> 0, (arg0 >>> 0) + arg1))
          } catch (err) {
            const idx = wasm!.__externref_table_alloc_command_export()
            wasm!.__wbindgen_externrefs.set(idx, err)
            wasm!.__wbindgen_exn_store_command_export(idx)
          }
        },
        __wbg_new_from_slice_b6858b485924da4e(ptr: number, len: number) {
          const base = (ptr >>> 0) / 4
          return new Float32Array(getF32().subarray(base, base + len))
        },
        __wbindgen_init_externref_table() {
          const table = wasm!.__wbindgen_externrefs
          const offset = table.grow(4)
          table.set(0, undefined)
          table.set(offset + 0, undefined)
          table.set(offset + 1, null)
          table.set(offset + 2, true)
          table.set(offset + 3, false)
        },
      },
    }

    const wasmBuffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
    const instantiated = await WebAssembly.instantiate(wasmBuffer, imports)
    wasm = instantiated.instance.exports as unknown as DfnWasmExports
    wasm.__wbindgen_start()
    dfnExports = wasm
    return wasm
  })().catch((err) => {
    dfnInitPromise = null
    throw err
  })

  return dfnInitPromise
}

function runDfnFrame(wasm: DfnWasmExports, handle: number, frame: Float32Array): Float32Array {
  const ptr = wasm.__wbindgen_malloc_command_export(frame.length * 4, 4) >>> 0
  new Float32Array(wasm.memory.buffer).set(frame, ptr / 4)
  return wasm.df_process_frame(handle, ptr, frame.length)
}

/**
 * 使用 DeepFilterNet3 WASM SIMD 对任意音频/视频文件进行 48kHz 全频带 AI 深度降噪。
 * 保留原始单声道或立体声布局，逐声道独立处理，并在帧间让出主线程保证界面流畅响应与可取消。
 */
export async function runDeepFilterDenoise(
  file: File,
  options: DeepFilterOptions,
): Promise<{ blob: Blob; sampleRate: number; durationSec: number }> {
  const { attenuationLimit, postFilterBeta, outputFormat, outputBitrate = '192k', signal, onProgress } = options

  const checkAbort = () => {
    if (signal?.aborted) throw new Error('已取消处理')
  }

  onProgress?.(4, '解码并重采样至 48 kHz…')
  const decoded = await decodeMediaToPcm(file, 48000, 'keep', (msg) => onProgress?.(6, msg))
  checkAbort()

  const totalSamples = decoded.channels[0]?.length ?? 0
  let outChannels: Float32Array[]

  if (canUseAudioAiWorker()) {
    try {
      outChannels = await runDeepFilterInWorker(decoded.channels, {
        attenuationLimit,
        postFilterBeta,
        signal,
        onProgress,
      })
    } catch (err) {
      if (err instanceof Error && err.message === 'WORKER_UNAVAILABLE') {
        outChannels = await runDeepFilterOnMainThread(decoded.channels, {
          attenuationLimit,
          postFilterBeta,
          signal,
          onProgress,
        })
      } else {
        throw err
      }
    }
  } else {
    outChannels = await runDeepFilterOnMainThread(decoded.channels, {
      attenuationLimit,
      postFilterBeta,
      signal,
      onProgress,
    })
  }

  checkAbort()
  onProgress?.(93, outputFormat === 'wav' ? '封装无损 WAV…' : `编码输出 ${outputFormat.toUpperCase()}…`)
  const wavBlob = encodeFloat32ToWavBlob(outChannels, 48000)
  const finalBlob = await convertWavBlobIfNeeded(wavBlob, outputFormat, outputBitrate)
  onProgress?.(100, 'AI 深度降噪完成')

  return {
    blob: finalBlob,
    sampleRate: 48000,
    durationSec: totalSamples / 48000,
  }
}

async function runDeepFilterOnMainThread(
  channels: Float32Array[],
  opts: {
    attenuationLimit: number
    postFilterBeta: number
    signal?: AbortSignal
    onProgress?: (pct: number, stage: string) => void
  },
): Promise<Float32Array[]> {
  const { attenuationLimit, postFilterBeta, signal, onProgress } = opts
  const checkAbort = () => {
    if (signal?.aborted) throw new Error('已取消处理')
  }

  const wasm = await ensureDfnWasm(onProgress)
  checkAbort()

  const outChannels: Float32Array[] = []
  const totalChannels = channels.length

  for (let ch = 0; ch < totalChannels; ch++) {
    const input = channels[ch]
    const handle = wasm.df_create_default(attenuationLimit)
    try {
      if (postFilterBeta > 0) {
        wasm.df_set_post_filter_beta(handle, postFilterBeta)
      }
      const frameLen = wasm.df_get_frame_length(handle)
      const totalFrames = Math.ceil(input.length / frameLen)
      const output = new Float32Array(input.length)
      const scratch = new Float32Array(frameLen)

      for (let f = 0; f < totalFrames; f++) {
        if ((f & 63) === 0) {
          checkAbort()
          const chFrac = (ch + f / Math.max(1, totalFrames)) / totalChannels
          onProgress?.(
            35 + Math.round(chFrac * 55),
            `AI 深度降噪中（声道 ${ch + 1}/${totalChannels} · ${Math.round(chFrac * 100)}%）…`,
          )
          await new Promise<void>((r) => setTimeout(r, 0))
        }

        const start = f * frameLen
        const end = Math.min(start + frameLen, input.length)
        const sliceLen = end - start
        if (sliceLen === frameLen) {
          const clean = runDfnFrame(wasm, handle, input.subarray(start, end))
          output.set(clean, start)
        } else {
          scratch.fill(0)
          scratch.set(input.subarray(start, end), 0)
          const clean = runDfnFrame(wasm, handle, scratch)
          output.set(clean.subarray(0, sliceLen), start)
        }
      }

      outChannels.push(output)
    } finally {
      wasm.df_free(handle)
    }
  }
  return outChannels
}
