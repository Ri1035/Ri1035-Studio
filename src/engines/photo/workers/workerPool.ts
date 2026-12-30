import { detectFormat, isHeicFile } from '../core/format'
import type { ProcessMeta, TaskSpec, WorkerRequest, WorkerResponse } from '../core/types'

export interface PoolResult {
  blob: Blob
  meta: ProcessMeta
}

export type ProgressCallback = (label: string) => void

interface PendingJob {
  file: File
  spec: TaskSpec
  resolve: (r: PoolResult) => void
  reject: (e: Error) => void
}

const POOL_SIZE = Math.min(3, Math.max(1, (navigator.hardwareConcurrency || 4) - 1))

let workers: Worker[] | null = null
const idle: Worker[] = []
const queue: PendingJob[] = []
let removeBgChain: Promise<void> = Promise.resolve()

function getWorkers(): Worker[] | null {
  if (workers !== null) return workers
  try {
    workers = Array.from(
      { length: POOL_SIZE },
      () => new Worker(new URL('./pipeline.worker.ts', import.meta.url), { type: 'module' }),
    )
    idle.push(...workers)
    return workers
  } catch {
    workers = []
    return null
  }
}

async function runOnWorker(worker: Worker, job: PendingJob): Promise<void> {
  try {
    const buffer = await job.file.arrayBuffer()
    const req: WorkerRequest = {
      id: crypto.randomUUID(),
      fileName: job.file.name,
      fileType: job.file.type,
      buffer,
      spec: job.spec,
    }
    await new Promise<void>((done) => {
      worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
        const res = event.data
        if (res.ok) {
          job.resolve({ blob: new Blob([res.buffer], { type: res.mime }), meta: res.meta })
        } else {
          job.reject(new Error(res.error))
        }
        done()
      }
      worker.onerror = (e) => {
        job.reject(new Error(e.message || 'Worker 执行失败'))
        done()
      }
      worker.postMessage(req)
    })
  } catch (err) {
    job.reject(err instanceof Error ? err : new Error(String(err)))
  } finally {
    idle.push(worker)
    dispatch()
  }
}

function dispatch() {
  while (idle.length > 0 && queue.length > 0) {
    const worker = idle.shift()!
    const job = queue.shift()!
    void runOnWorker(worker, job)
  }
}

function runRemoveBgSerial(
  file: File,
  spec: TaskSpec,
  onProgress?: ProgressCallback,
): Promise<PoolResult> {
  const run = async (): Promise<PoolResult> => {
    if (!spec.removeBg) throw new Error('缺少抠图参数')
    onProgress?.('准备本地 IS-Net 引擎')
    const { removeBackground } = await import('../core/removeBg')
    const r = await removeBackground(file, spec.removeBg, (label, pct) => {
      onProgress?.(pct !== undefined && pct > 0 && pct < 100 ? `${label} (${pct}%)` : label)
    })
    return {
      blob: r.blob,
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
  const next = removeBgChain.then(run, run)
  removeBgChain = next.then(
    () => undefined,
    () => undefined,
  )
  return next
}

/**
 * 提交图片处理任务。
 * - `dpi` 模式走轻量字节补丁快路径，零 WASM 开销；
 * - `remove-bg` 按需加载统一 R2 IS-Net 抠图并在主线程串行执行；
 * - 其余编码/变换分发至 Web Worker 池，不阻塞界面。
 */
export async function runTask(
  file: File,
  spec: TaskSpec,
  onProgress?: ProgressCallback,
): Promise<PoolResult> {
  if (spec.mode === 'dpi') {
    const { processDpiTask } = await import('../core/dpiFast')
    const buffer = await file.arrayBuffer()
    const out = processDpiTask(buffer, file.name, file.type, spec.dpi)
    return { blob: new Blob([out.buffer], { type: out.mime }), meta: out.meta }
  }

  if (spec.mode === 'remove-bg') {
    return runRemoveBgSerial(file, spec, onProgress)
  }

  const inputFmt = detectFormat(file.name, file.type)
  if (spec.mode === 'gif' || inputFmt === 'gif' || isHeicFile(file.name, file.type)) {
    const { processImage } = await import('../core/pipeline')
    const buffer = await file.arrayBuffer()
    const out = await processImage(buffer, file.name, file.type, spec)
    return { blob: new Blob([out.buffer], { type: out.mime }), meta: out.meta }
  }

  const list = getWorkers()
  if (list && list.length > 0) {
    return new Promise<PoolResult>((resolve, reject) => {
      queue.push({ file, spec, resolve, reject })
      dispatch()
    })
  }

  const { processImage } = await import('../core/pipeline')
  const buffer = await file.arrayBuffer()
  const out = await processImage(buffer, file.name, file.type, spec)
  return { blob: new Blob([out.buffer], { type: out.mime }), meta: out.meta }
}
