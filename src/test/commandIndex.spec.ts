import { describe, expect, it } from 'vitest'
import {
  searchStudioCommands,
  STUDIO_COMMANDS,
  TOTAL_STUDIO_TOOLS,
} from '../shared/commandIndex'
import { useSidebarStore } from '../shared/sidebarStore'

describe('全局 Ctrl+K 工具索引与侧栏收起状态', () => {
  it('覆盖全站全部本地工具且所有 ID 唯一', () => {
    expect(TOTAL_STUDIO_TOOLS).toBeGreaterThanOrEqual(94)
    const ids = STUDIO_COMMANDS.map((c) => c.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('支持中英文与关键词模糊检索（含音频降噪与人声伴奏分离）并返回正确目标路由', () => {
    const watermarkHits = searchStudioCommands('去水印')
    expect(watermarkHits.some((h) => h.route === '/photo?mode=eraser')).toBe(true)

    const dpiHits = searchStudioCommands('300dpi')
    expect(dpiHits[0]?.route).toBe('/photo?mode=dpi')

    const gifHits = searchStudioCommands('video gif')
    expect(gifHits.some((h) => h.route === '/video/tool/video-to-gif')).toBe(true)

    const denoiseHits = searchStudioCommands('降噪')
    expect(denoiseHits.some((h) => h.route === '/video/tool/audio-denoise')).toBe(true)

    const vocalHits = searchStudioCommands('伴奏')
    expect(vocalHits.some((h) => h.route === '/video/tool/vocal-separation')).toBe(true)

    const qrHits = searchStudioCommands('二维码')
    expect(qrHits[0]?.route).toBe('/tools/qrcode')

    const defaultFeatured = searchStudioCommands('')
    expect(defaultFeatured.length).toBeGreaterThanOrEqual(10)
  })

  it('四大工坊左侧栏收起状态独立互不干扰', () => {
    const store = useSidebarStore.getState()
    store.setCollapsed('photo', false)
    store.setCollapsed('vector', false)

    store.toggle('photo')
    expect(useSidebarStore.getState().collapsed.photo).toBe(true)
    expect(useSidebarStore.getState().collapsed.vector).toBe(false)

    store.toggle('photo')
    expect(useSidebarStore.getState().collapsed.photo).toBe(false)
  })
})
