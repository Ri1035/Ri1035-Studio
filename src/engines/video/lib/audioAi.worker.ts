/**
 * 音频 AI 独立后台推理 Worker：
 *  - 任务 1（denoise）：DeepFilterNet3 Rust WASM SIMD（48 kHz 播客级人声降噪）
 *  - 任务 2（vocal-sep）：UVR MDX-Net Kim_Vocal_2（WebGPU 优先 / WASM SIMD 回退 + PffftSTFT 双轨分离）
 *
 * 优势：
 *  1) 全程隔离于独立线程，长音频（5~30 分钟）推理期间主线程完全不卡顿；
 *  2) PCM 浮点缓冲区经 Transferable 零拷贝收发；
 *  3) 用户点击「取消」时主线程可直接 terminate() 瞬间中断并释放 WASM / 显存；
 *  4) 模型写入 Cache Storage 时自动通过 BroadcastChannel 通知顶栏实时更新缓存数量。
 */
import {
  createOrtSession,
  fetchCachedBytes,
  loadOrtRuntime,
  type OrtLike,
  type OrtSessionLike,
} from '../../ai/ai-runtime.js'
import { AI_R2_VECTOR_ROOT } from '../../ai/modelHub'
import { PffftSTFT } from './pffftStft.js'

const DFN3_WASM_URL = `${AI_R2_VECTOR_ROOT}ai-audio/v1/deepfilternet3-simd.wasm`
const KIM_VOCAL_2_URL = `${AI_R2_VECTOR_ROOT}ai-audio/v1/Kim_Vocal_2.onnx`

const KIM_VOCAL_2_CONFIG = {
  nFft: 7680,
  hopLength: 1024,
  dimF: 3072,
  segmentSize: 256,
  compensate: 1.009,
} as const

export type AudioAiWorkerReq =
  | {
      id: string
      task: 'denoise'
      channels: Float32Array[]
      attenuationLimit: number
      postFilterBeta: number
    }
  | {
      id: string
      task: 'vocal-sep'
      channels: [Float32Array, Float32Array]
      overlap: number
    }

interface DfnWasmExports {
  memory: WebAssembly.Memory
  __wbindgen_externrefs: WebAssembly.Table
  __wbindgen_start: () => void
  __wbindgen_malloc_command_export: (size: number, align: number) => number
  __wbindgen_exn_store_command_export: (idx: number) => void
  __externref_table_alloc_command_export: () => number
  df_create_default: (attenLimit: number) => number
  df_set_post_filter_beta: (handle: number, beta: number) => void
  df_get_frame_length: (handle: number) => number
  df_process_frame: (handle: number, ptr: number, len: number) => Float32Array
  df_free: (handle: number) => void
}

const workerScope = self as unknown as {
  onmessage: ((ev: MessageEvent<AudioAiWorkerReq>) => void) | null
  postMessage(message: unknown, transfer?: Transferable[]): void
}

let dfnExports: DfnWasmExports | null = null
let dfnInitPromise: Promise<DfnWasmExports> | null = null

let cachedOrt: OrtLike | null = null
let cachedSession: OrtSessionLike | null = null
let cachedStft: PffftSTFT | null = null
let cachedBackend: 'webgpu' | 'wasm' = 'wasm'

async function ensureDfnWasm(onProgress: (pct: number, stage: string) => void): Promise<DfnWasmExports> {
  if (dfnExports) return dfnExports
  if (dfnInitPromise) return dfnInitPromise

  dfnInitPromise = (async () => {
    onProgress(4, '检查 DeepFilterNet3 模型缓存…')
    const { bytes, fromCache } = await fetchCachedBytes(
      DFN3_WASM_URL,
      'application/wasm',
      (loaded, total, cached) => {
        if (cached) {
          onProgress(22, '已命中本地缓存，正在初始化后台 WASM 引擎…')
        } else if (total > 0) {
          const pct = 5 + Math.round((loaded / total) * 20)
          const mb = (loaded / (1024 * 1024)).toFixed(1)
          const totalMb = (total / (1024 * 1024)).toFixed(1)
          onProgress(pct, `首次按需下载 DeepFilterNet3 (${mb} / ${totalMb} MB)…`)
        }
      },
    )
    if (!fromCache) {
      onProgress(26, '模型已缓存至本地，正在编译 WASM SIMD…')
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

function peakAbs(channels: Float32Array[]): number {
  let max = 0
  for (const ch of channels) {
    for (let i = 0; i < ch.length; i++) {
      const a = Math.abs(ch[i])
      if (a > max) max = a
    }
  }
  return max
}

function clampNormalize(channels: Float32Array[]): Float32Array[] {
  const peak = peakAbs(channels)
  if (peak <= 0.99) return channels
  const gain = 0.985 / peak
  return channels.map((ch) => {
    const out = new Float32Array(ch.length)
    for (let i = 0; i < ch.length; i++) out[i] = ch[i] * gain
    return out
  })
}

function buildHannWindow(len: number): Float32Array {
  const win = new Float32Array(len)
  const denom = Math.max(1, len - 1)
  for (let i = 0; i < len; i++) {
    win[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / denom))
  }
  return win
}

async function ensureMdxSession(
  onProgress: (pct: number, stage: string) => void,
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

  onProgress(4, '后台加载 ONNX 运行时（优先 WebGPU 加速）…')
  const { ort, hasWebGpu } = await loadOrtRuntime({
    preferWebGpu: true,
    onProgress: (p, msg) => onProgress(Math.min(10, p), msg),
  })

  onProgress(10, '检查 UVR Kim_Vocal_2 模型缓存…')
  const { bytes, fromCache } = await fetchCachedBytes(
    KIM_VOCAL_2_URL,
    'application/octet-stream',
    (loaded, total, cached) => {
      if (cached) {
        onProgress(28, '已命中本地缓存，正在编译推理图…')
      } else if (total > 0) {
        const pct = 10 + Math.round((loaded / total) * 20)
        const mb = (loaded / (1024 * 1024)).toFixed(1)
        const totalMb = (total / (1024 * 1024)).toFixed(1)
        onProgress(pct, `首次按需下载 Kim_Vocal_2 模型 (${mb} / ${totalMb} MB)…`)
      }
    },
  )
  if (!fromCache) {
    onProgress(31, '模型已缓存至本地，正在创建后台推理会话…')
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

async function handleDenoise(
  id: string,
  channels: Float32Array[],
  attenuationLimit: number,
  postFilterBeta: number,
): Promise<void> {
  const sendProgress = (pct: number, stage: string) =>
    workerScope.postMessage({ id, type: 'progress', pct, stage })

  const wasm = await ensureDfnWasm(sendProgress)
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
        if ((f & 127) === 0) {
          const chFrac = (ch + f / Math.max(1, totalFrames)) / totalChannels
          sendProgress(
            35 + Math.round(chFrac * 55),
            `后台线程 AI 降噪中（声道 ${ch + 1}/${totalChannels} · ${Math.round(chFrac * 100)}%）…`,
          )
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

  workerScope.postMessage(
    { id, type: 'done-denoise', channels: outChannels },
    outChannels.map((c) => c.buffer),
  )
}

async function handleVocalSep(
  id: string,
  rawChannels: [Float32Array, Float32Array],
  overlap: number,
): Promise<void> {
  const sendProgress = (pct: number, stage: string) =>
    workerScope.postMessage({ id, type: 'progress', pct, stage })

  const { ort, session, stft, backend } = await ensureMdxSession(sendProgress)
  const numSamples = rawChannels[0]?.length ?? 0
  if (numSamples === 0) throw new Error('音频轨道为空，无法分离')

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
    sendProgress(
      38 + Math.round(frac * 52),
      `后台 ${backendLabel} 分离中（分段 ${chunkIdx}/${totalChunks}）…`,
    )
  }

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

  const safeVocals = clampNormalize([vocalsL, vocalsR])
  const safeInst = clampNormalize([instL, instR])

  workerScope.postMessage(
    {
      id,
      type: 'done-vocal-sep',
      vocals: safeVocals,
      instrumental: safeInst,
      backend,
    },
    [
      safeVocals[0].buffer,
      safeVocals[1].buffer,
      safeInst[0].buffer,
      safeInst[1].buffer,
    ],
  )
}

workerScope.onmessage = (ev: MessageEvent<AudioAiWorkerReq>) => {
  const req = ev.data
  const run =
    req.task === 'denoise'
      ? handleDenoise(req.id, req.channels, req.attenuationLimit, req.postFilterBeta)
      : handleVocalSep(req.id, req.channels, req.overlap)

  run.catch((err: unknown) => {
    workerScope.postMessage({
      id: req.id,
      type: 'error',
      error: err instanceof Error ? err.message : String(err),
    })
  })
}
