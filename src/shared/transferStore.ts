import { create } from 'zustand'

export type TransferTarget =
  | 'vector-r2v'
  | 'vector-v2r'
  | 'vector-matte'
  | 'vector-opt'
  | 'vector-icon'
  | 'photo'
  | 'eraser'
  | 'collage'

export interface TransferPayload {
  target: TransferTarget
  files: File[]
  sourceLabel?: string
  createdAt: number
}

interface StudioTransferState {
  pending: Partial<Record<TransferTarget, TransferPayload>>
  sendFiles: (target: TransferTarget, files: File[], sourceLabel?: string) => void
  sendFile: (target: TransferTarget, file: File, sourceLabel?: string) => void
  consume: (target: TransferTarget) => TransferPayload | null
  peek: (target: TransferTarget) => TransferPayload | null
}

/**
 * 全站纯内存零拷贝图像流转总线。
 * 在 6 大工坊之间直接传递 File/Blob，无需下载再上传、无需整页重载。
 */
export const useStudioTransfer = create<StudioTransferState>((set, get) => ({
  pending: {},

  sendFiles: (target, files, sourceLabel) => {
    if (!files.length) return
    set((s) => ({
      pending: {
        ...s.pending,
        [target]: { target, files, sourceLabel, createdAt: Date.now() },
      },
    }))
  },

  sendFile: (target, file, sourceLabel) => {
    get().sendFiles(target, [file], sourceLabel)
  },

  consume: (target) => {
    const hit = get().pending[target] ?? null
    if (hit) {
      set((s) => {
        const next = { ...s.pending }
        delete next[target]
        return { pending: next }
      })
    }
    return hit
  },

  peek: (target) => get().pending[target] ?? null,
}))
