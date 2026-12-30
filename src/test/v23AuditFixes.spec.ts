import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  AI_LAMA_SOURCES,
  AI_MODELS,
  AI_R2_ERASER_BASE,
  AI_R2_VECTOR_ROOT,
  prefetchAiModel,
} from '../engines/ai/modelHub'
import { MODEL as ERASER_MODEL, R2_BASE as ERASER_R2_BASE, SOURCES as ERASER_SOURCES } from '../engines/eraser/core/model'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')

function createMockCacheStorage() {
  const buckets = new Map<string, Map<string, Response>>()
  return {
    buckets,
    storage: {
      open: async (name: string) => {
        let map = buckets.get(name)
        if (!map) {
          map = new Map<string, Response>()
          buckets.set(name, map)
        }
        return {
          match: async (key: string) => map!.get(key),
          put: async (key: string, res: Response) => {
            map!.set(key, res)
          },
          delete: async (key: string) => map!.delete(key),
        }
      },
      delete: async (name: string) => buckets.delete(name),
    },
  }
}

describe('v2.3 自建 R2 统一托管与多源自动降级验证', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('全部 5 套按需 AI 模型均已归口至自建 vectorkit-models R2 桶，且零残留旧 401 域名', () => {
    expect(AI_MODELS).toHaveLength(5)
    for (const model of AI_MODELS) {
      expect(model.downloadUrl.startsWith(AI_R2_VECTOR_ROOT)).toBe(true)
    }

    const modelHubSrc = fs.readFileSync(path.join(root, 'src/engines/ai/modelHub.ts'), 'utf8')
    const eraserModelSrc = fs.readFileSync(path.join(root, 'src/engines/eraser/core/model.ts'), 'utf8')
    expect(modelHubSrc).not.toContain('pub-28dc380f7924f1c8c373137944c8a38')
    expect(eraserModelSrc).not.toContain('pub-28dc380f7924f1c8c373137944c8a38')
  })

  it('LaMa 下载源在模型中心与框选消除之间严格同步，并保留三源降级链路', () => {
    expect(ERASER_R2_BASE).toBe(AI_R2_ERASER_BASE)
    expect(ERASER_SOURCES).toHaveLength(3)
    expect(ERASER_SOURCES.map((s) => s.url)).toEqual(AI_LAMA_SOURCES.map((s) => s.url))

    const lama = AI_MODELS.find((m) => m.id === 'lama')
    expect(lama?.downloadUrl).toBe(`${AI_R2_VECTOR_ROOT}ai-eraser/v1/lama_fp32.onnx`)
    expect(lama?.fallbackUrls).toEqual([AI_LAMA_SOURCES[1].url, AI_LAMA_SOURCES[2].url])
    expect(lama?.cacheName).toBe(ERASER_MODEL.cacheName)
    expect(lama?.cacheUrl).toBe(ERASER_MODEL.cacheKey)
  })

  it('prefetchAiModel 在主源返回 401 时自动降级至备用源并写入浏览器缓存', async () => {
    const payload = new Uint8Array(2048).fill(7)
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('Unauthorized', { status: 401 }))
      .mockResolvedValueOnce(
        new Response(payload, {
          status: 200,
          headers: { 'Content-Length': String(payload.byteLength) },
        }),
      )
    const mockCaches = createMockCacheStorage()

    vi.stubGlobal('fetch', fetchMock)
    vi.stubGlobal('caches', mockCaches.storage)

    const progresses: number[] = []
    await prefetchAiModel('lama', (pct) => progresses.push(pct))

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(fetchMock.mock.calls[0]?.[0]).toBe(AI_LAMA_SOURCES[0].url)
    expect(fetchMock.mock.calls[1]?.[0]).toBe(AI_LAMA_SOURCES[1].url)
    expect(progresses.at(-1)).toBe(100)

    const cached = mockCaches.buckets.get(ERASER_MODEL.cacheName)?.get(ERASER_MODEL.cacheKey)
    expect(cached).toBeDefined()
    expect(Number(cached?.headers.get('Content-Length'))).toBe(payload.byteLength)
  })

  it('prefetchAiModel 在所有源均失败时返回可读的中文汇总报错', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('err', { status: 502 }))
      .mockResolvedValueOnce(new Response('err', { status: 404 }))
      .mockRejectedValueOnce(new Error('network down'))
    vi.stubGlobal('fetch', fetchMock)

    await expect(prefetchAiModel('lama')).rejects.toThrow(/模型拉取失败：.*HTTP 502.*HTTP 404.*network down/)
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })

  it('个人主页模型矩阵直接消费 AI_MODELS，与 5 套模型始终保持同步', () => {
    const homeSrc = fs.readFileSync(path.join(root, 'src/workspaces/home/HomeWorkspace.tsx'), 'utf8')
    expect(homeSrc).toContain('AI_MODELS')
    expect(homeSrc).toContain('AI_MODELS.map(')
  })
})
