/**
 * 音频 AI 后台 Worker 客户端协调器：
 *  - 常驻复用同一独立线程（模型与会话零重复编译）；
 *  - 支持 AbortSignal 瞬间 terminate() 强断并立即回收 WASM / GPU 内存；
 *  - 清空全局模型缓存时自动销毁空闲 Worker 释放内存。
 */
import { registerAiSessionReset } from '../../ai/ai-runtime.js'

type AudioAiWorkerResp =
  | { id: string; type: 'progress'; pct: number; stage: string }
  | { id: string; type: 'done-denoise'; channels: Float32Array[] }
  | {
      id: string
      type: 'done-vocal-sep'
      vocals: [Float32Array, Float32Array]
      instrumental: [Float32Array, Float32Array]
      backend: 'webgpu' | 'wasm'
    }
  | { id: string; type: 'error'; error: string }

let sharedWorker: Worker | null = null

export function terminateAudioAiWorker(): void {
  if (sharedWorker) {
    try {
      sharedWorker.terminate()
    } catch {
      /* ignore */
    }
    sharedWorker = null
  }
}

registerAiSessionReset(() => {
  terminateAudioAiWorker()
})

function acquireWorker(): Worker | null {
  if (typeof Worker === 'undefined') return null
  if (sharedWorker) return sharedWorker
  try {
    sharedWorker = new Worker(new URL('./audioAi.worker.ts', import.meta.url), { type: 'module' })
    return sharedWorker
  } catch {
    return null
  }
}

export function canUseAudioAiWorker(): boolean {
  return typeof Worker !== 'undefined'
}

export function runDeepFilterInWorker(
  channels: Float32Array[],
  opts: {
    attenuationLimit: number
    postFilterBeta: number
    signal?: AbortSignal
    onProgress?: (pct: number, stage: string) => void
  },
): Promise<Float32Array[]> {
  const worker = acquireWorker()
  if (!worker) return Promise.reject(new Error('WORKER_UNAVAILABLE'))
  if (opts.signal?.aborted) return Promise.reject(new Error('已取消处理'))

  const id = crypto.randomUUID()
  const payloadChannels = channels.map((ch) => new Float32Array(ch))

  return new Promise<Float32Array[]>((resolve, reject) => {
    const cleanup = () => {
      worker.removeEventListener('message', onMsg)
      worker.removeEventListener('error', onErr)
      opts.signal?.removeEventListener('abort', onAbort)
    }

    const onAbort = () => {
      cleanup()
      terminateAudioAiWorker()
      reject(new Error('已取消处理'))
    }

    const onMsg = (ev: MessageEvent<AudioAiWorkerResp>) => {
      const msg = ev.data
      if (msg.id !== id) return
      if (msg.type === 'progress') {
        opts.onProgress?.(msg.pct, msg.stage)
      } else if (msg.type === 'done-denoise') {
        cleanup()
        resolve(msg.channels)
      } else if (msg.type === 'error') {
        cleanup()
        reject(new Error(msg.error || 'AI 深度降噪失败'))
      }
    }

    const onErr = (ev: ErrorEvent) => {
      cleanup()
      terminateAudioAiWorker()
      reject(new Error(ev.message || '音频 AI 后台线程执行异常'))
    }

    worker.addEventListener('message', onMsg)
    worker.addEventListener('error', onErr)
    opts.signal?.addEventListener('abort', onAbort, { once: true })

    worker.postMessage(
      {
        id,
        task: 'denoise',
        channels: payloadChannels,
        attenuationLimit: opts.attenuationLimit,
        postFilterBeta: opts.postFilterBeta,
      },
      payloadChannels.map((c) => c.buffer),
    )
  })
}

export function runVocalSeparationInWorker(
  channels: [Float32Array, Float32Array],
  opts: {
    overlap: number
    signal?: AbortSignal
    onProgress?: (pct: number, stage: string) => void
  },
): Promise<{
  vocals: [Float32Array, Float32Array]
  instrumental: [Float32Array, Float32Array]
  backend: 'webgpu' | 'wasm'
}> {
  const worker = acquireWorker()
  if (!worker) return Promise.reject(new Error('WORKER_UNAVAILABLE'))
  if (opts.signal?.aborted) return Promise.reject(new Error('已取消处理'))

  const id = crypto.randomUUID()
  const payloadChannels: [Float32Array, Float32Array] = [
    new Float32Array(channels[0]),
    new Float32Array(channels[1]),
  ]

  return new Promise((resolve, reject) => {
    const cleanup = () => {
      worker.removeEventListener('message', onMsg)
      worker.removeEventListener('error', onErr)
      opts.signal?.removeEventListener('abort', onAbort)
    }

    const onAbort = () => {
      cleanup()
      terminateAudioAiWorker()
      reject(new Error('已取消处理'))
    }

    const onMsg = (ev: MessageEvent<AudioAiWorkerResp>) => {
      const msg = ev.data
      if (msg.id !== id) return
      if (msg.type === 'progress') {
        opts.onProgress?.(msg.pct, msg.stage)
      } else if (msg.type === 'done-vocal-sep') {
        cleanup()
        resolve({
          vocals: msg.vocals,
          instrumental: msg.instrumental,
          backend: msg.backend,
        })
      } else if (msg.type === 'error') {
        cleanup()
        reject(new Error(msg.error || 'AI 音轨分离失败'))
      }
    }

    const onErr = (ev: ErrorEvent) => {
      cleanup()
      terminateAudioAiWorker()
      reject(new Error(ev.message || '音频 AI 后台线程执行异常'))
    }

    worker.addEventListener('message', onMsg)
    worker.addEventListener('error', onErr)
    opts.signal?.addEventListener('abort', onAbort, { once: true })

    worker.postMessage(
      {
        id,
        task: 'vocal-sep',
        channels: payloadChannels,
        overlap: opts.overlap,
      },
      [payloadChannels[0].buffer, payloadChannels[1].buffer],
    )
  })
}
