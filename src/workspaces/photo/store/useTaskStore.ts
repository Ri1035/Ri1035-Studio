import { create } from 'zustand'
import { isJpeg, readJpegDpi } from '../../../engines/photo/core/dpi-jpeg'
import { isPng, readPngDpi } from '../../../engines/photo/core/dpi-png'
import { runTask } from '../../../engines/photo/workers/workerPool'
import { FORMAT_EXT, type ProcessMeta, type TaskSpec } from '../../../engines/photo/core/types'
import { outputName } from '../../../engines/photo/utils/format'

export type TaskStatus = 'pending' | 'running' | 'done' | 'error'

export interface TaskItem {
  id: string
  file: File
  name: string
  size: number
  /** 原图预览 URL（gif 动图可直接预览；heic 等无法预览时为空） */
  previewUrl: string | null
  /** 导入后异步探测出的原图真实像素宽高，用于处理前预估输出尺寸 */
  origWidth?: number
  origHeight?: number
  /** 导入后异步探测出的原图 DPI（JPG/PNG 头文件读取，未标注时为 null） */
  origDpi?: number | null
  status: TaskStatus
  progressLabel?: string
  result?: {
    blob: Blob
    url: string
    size: number
    outName: string
    meta: ProcessMeta
  }
  error?: string
}

const MAX_FILES = 100

function makePreview(file: File): string | null {
  if (file.type.startsWith('image/') && !/heic|heif/i.test(file.type)) {
    return URL.createObjectURL(file)
  }
  return null
}

function probeDimensions(url: string): Promise<{ width: number; height: number } | null> {
  if (typeof Image === 'undefined') return Promise.resolve(null)
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => {
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        resolve({ width: img.naturalWidth, height: img.naturalHeight })
      } else {
        resolve(null)
      }
    }
    img.onerror = () => resolve(null)
    img.src = url
  })
}

async function probeDpi(file: File): Promise<number | null> {
  try {
    // 仅截取前 256 KB 头文件即可解析 JPG APP0/APP1/APP13 与 PNG pHYs/eXIf/iTXt，极速零负担
    const slice = file.slice(0, Math.min(file.size, 262144))
    const bytes = new Uint8Array(await slice.arrayBuffer())
    if (isPng(bytes)) return readPngDpi(bytes)
    if (isJpeg(bytes)) return readJpegDpi(bytes)
    return null
  } catch {
    return null
  }
}

interface TaskState {
  tasks: TaskItem[]
  selectedId: string | null
  running: boolean
  addFiles: (files: File[]) => number
  selectTask: (id: string | null) => void
  removeTask: (id: string) => void
  clearAll: () => void
  /** 链式接力：把已完成任务的产出无损替换回输入队列，继续下一道工序 */
  promoteResultsToInput: () => number
  startAll: (spec: TaskSpec) => Promise<void>
  startPending: (spec: TaskSpec) => Promise<void>
}

async function runBatch(
  targets: TaskItem[],
  spec: TaskSpec,
  set: (fn: (s: TaskState) => Partial<TaskState>) => void,
) {
  if (targets.length === 0) return
  set(() => ({ running: true }))

  const patch = (id: string, p: Partial<TaskItem>) =>
    set((s) => ({ tasks: s.tasks.map((t) => (t.id === id ? { ...t, ...p } : t)) }))

  await Promise.all(
    targets.map(async (task) => {
      if (task.result?.url) URL.revokeObjectURL(task.result.url)
      let lastLabel = ''
      patch(task.id, { status: 'running', progressLabel: undefined, error: undefined, result: undefined })
      try {
        const { blob, meta } = await runTask(task.file, spec, (label) => {
          if (label !== lastLabel) {
            lastLabel = label
            patch(task.id, { progressLabel: label })
          }
        })
        const outName = outputName(task.name, FORMAT_EXT[meta.format])
        patch(task.id, {
          status: 'done',
          progressLabel: undefined,
          ...(meta.originalWidth > 0 && meta.originalHeight > 0
            ? { origWidth: meta.originalWidth, origHeight: meta.originalHeight }
            : {}),
          ...(meta.originalDpi !== undefined ? { origDpi: meta.originalDpi } : {}),
          result: {
            blob,
            url: URL.createObjectURL(blob),
            size: blob.size,
            outName,
            meta,
          },
        })
      } catch (err) {
        patch(task.id, {
          status: 'error',
          progressLabel: undefined,
          error: err instanceof Error ? err.message : String(err),
        })
      }
    }),
  )
  set(() => ({ running: false }))
}

function hydrateItemMetadata(
  items: TaskItem[],
  set: (fn: (s: TaskState) => Partial<TaskState>) => void,
  get: () => TaskState,
) {
  for (const item of items) {
    if (item.previewUrl) {
      void probeDimensions(item.previewUrl).then((dim) => {
        if (!dim || !get().tasks.some((t) => t.id === item.id)) return
        set((s) => ({
          tasks: s.tasks.map((t) =>
            t.id === item.id && !t.origWidth
              ? { ...t, origWidth: dim.width, origHeight: dim.height }
              : t,
          ),
        }))
      })
    }
    void probeDpi(item.file).then((dpi) => {
      if (!get().tasks.some((t) => t.id === item.id)) return
      set((s) => ({
        tasks: s.tasks.map((t) => (t.id === item.id && t.origDpi === undefined ? { ...t, origDpi: dpi } : t)),
      }))
    })
  }
}

export const useTaskStore = create<TaskState>((set, get) => ({
  tasks: [],
  selectedId: null,
  running: false,

  addFiles: (files) => {
    const { tasks, selectedId } = get()
    const room = MAX_FILES - tasks.length
    const accepted = files.slice(0, Math.max(0, room))
    if (accepted.length === 0) return 0
    const items: TaskItem[] = accepted.map((file) => ({
      id: crypto.randomUUID(),
      file,
      name: file.name,
      size: file.size,
      previewUrl: makePreview(file),
      status: 'pending',
    }))
    const nextSelected = selectedId && tasks.some((t) => t.id === selectedId) ? selectedId : items[0].id
    set({ tasks: [...tasks, ...items], selectedId: nextSelected })
    hydrateItemMetadata(items, set, get)
    return accepted.length
  },

  selectTask: (id) => set({ selectedId: id }),

  removeTask: (id) => {
    const { tasks, selectedId } = get()
    const idx = tasks.findIndex((t) => t.id === id)
    if (idx === -1) return
    const target = tasks[idx]
    if (target.previewUrl) URL.revokeObjectURL(target.previewUrl)
    if (target.result) URL.revokeObjectURL(target.result.url)
    const remaining = tasks.filter((t) => t.id !== id)
    let nextSelected = selectedId
    if (selectedId === id) {
      nextSelected = remaining[idx]?.id ?? remaining[idx - 1]?.id ?? null
    }
    set({ tasks: remaining, selectedId: nextSelected })
  },

  clearAll: () => {
    for (const t of get().tasks) {
      if (t.previewUrl) URL.revokeObjectURL(t.previewUrl)
      if (t.result) URL.revokeObjectURL(t.result.url)
    }
    set({ tasks: [], selectedId: null })
  },

  promoteResultsToInput: () => {
    const { tasks, selectedId } = get()
    let promoted = 0
    const nextTasks: TaskItem[] = tasks.map((t) => {
      if (t.status !== 'done' || !t.result) return t
      promoted++
      const res = t.result
      const nextFile = new File([res.blob], res.outName, { type: res.blob.type || 'image/png' })
      if (t.previewUrl) URL.revokeObjectURL(t.previewUrl)
      URL.revokeObjectURL(res.url)
      return {
        id: t.id,
        file: nextFile,
        name: res.outName,
        size: nextFile.size,
        previewUrl: makePreview(nextFile),
        origWidth: res.meta.width > 0 ? res.meta.width : t.origWidth,
        origHeight: res.meta.height > 0 ? res.meta.height : t.origHeight,
        origDpi: res.meta.dpi ?? t.origDpi,
        status: 'pending',
      }
    })
    if (promoted === 0) return 0
    set({ tasks: nextTasks, selectedId })
    hydrateItemMetadata(nextTasks, set, get)
    return promoted
  },

  startAll: async (spec) => {
    const pending = get().tasks.filter((t) => t.status !== 'running')
    await runBatch(pending, spec, set)
  },

  startPending: async (spec) => {
    const pending = get().tasks.filter((t) => t.status === 'pending')
    await runBatch(pending, spec, set)
  },
}))
