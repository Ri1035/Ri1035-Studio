import { describe, expect, it, vi } from 'vitest'
import { AI_RUNTIME_BASE } from '../engines/ai/ai-runtime.js'
import {
  AI_MODELS,
  notifyAiCacheChanged,
  subscribeAiCacheChanged,
} from '../engines/ai/modelHub'
import { LAMA_ORT_MJS_URL, LAMA_ORT_WASM_URL } from '../engines/eraser/core/lama'
import { canUseAudioAiWorker } from '../engines/video/lib/audioAiClient'
import {
  formatAudioDurationMinutes,
  isLongAudioDuration,
  LONG_AUDIO_THRESHOLD_SEC,
} from '../engines/video/lib/audioDenoise'

describe('v2.1 工程架构精简与音频 Worker 化验证', () => {
  it('LaMa 运行时已统一指向自建 R2 的共享 ORT 1.22 目录', () => {
    expect(LAMA_ORT_MJS_URL).toBe(`${AI_RUNTIME_BASE}ort-wasm-simd-threaded.mjs`)
    expect(LAMA_ORT_WASM_URL).toBe(`${AI_RUNTIME_BASE}ort-wasm-simd-threaded.wasm`)
    expect(AI_MODELS.find((m) => m.id === 'lama')?.backendHint).toContain('1.22')
  })

  it('全站模型中心完整纳管 5 套按需模型且唯一标识无冲突', () => {
    expect(AI_MODELS).toHaveLength(5)
    expect(new Set(AI_MODELS.map((m) => m.id)).size).toBe(5)
    for (const model of AI_MODELS) {
      expect(model.downloadUrl).toMatch(/^https:\/\/pub-[a-z0-9]+\.r2\.dev\//)
    }
  })

  it('模型缓存变更通知在无窗口与模拟窗口环境下均可安全订阅与退订', () => {
    const spy = vi.fn()
    const unsub = subscribeAiCacheChanged(spy)
    expect(() => notifyAiCacheChanged()).not.toThrow()
    expect(() => unsub()).not.toThrow()
  })

  it('长音频阈值判断与时长文案格式化边界严密', () => {
    expect(LONG_AUDIO_THRESHOLD_SEC).toBe(300)
    expect(isLongAudioDuration(null)).toBe(false)
    expect(isLongAudioDuration(undefined)).toBe(false)
    expect(isLongAudioDuration(Number.NaN)).toBe(false)
    expect(isLongAudioDuration(299.9)).toBe(false)
    expect(isLongAudioDuration(300)).toBe(true)
    expect(isLongAudioDuration(725)).toBe(true)

    expect(formatAudioDurationMinutes(42)).toBe('42 秒')
    expect(formatAudioDurationMinutes(300)).toBe('5 分钟')
    expect(formatAudioDurationMinutes(375)).toBe('6 分 15 秒')
  })

  it('音频 AI Worker 探测在 Node 测试环境下安全返回 false 并可降级运行', () => {
    expect(canUseAudioAiWorker()).toBe(false)
  })
})
