import { describe, expect, it } from 'vitest'
import { findCommandByLocation, searchStudioCommands } from '../shared/commandIndex'
import { useRecentToolsStore } from '../shared/recentToolsStore'
import { resolveStudioTitle } from '../shared/useDocumentTitle'

describe('v1.6 效率与路由解析特性', () => {
  it('能根据路径与查询参数准确反查工具并生成动态标签页标题', () => {
    expect(findCommandByLocation('/photo', '?mode=eraser')?.id).toBe('photo-eraser')
    expect(findCommandByLocation('/tools/json-parser', '')?.id).toBe('dev-json')
    expect(findCommandByLocation('/video/tool/video-converter', '')?.id).toBe(
      'video-video-converter',
    )

    expect(resolveStudioTitle('/', '')).toContain('Ri1035-Studio')
    expect(resolveStudioTitle('/home', '')).toBe('个人主页 · Ri1035-Studio')
    expect(resolveStudioTitle('/photo', '?mode=eraser')).toBe('框选消除 · Ri1035-Studio')
    expect(resolveStudioTitle('/tools/qrcode', '')).toBe('二维码生成 · Ri1035-Studio')
  })

  it('最近使用记录支持去重、置顶与上限 6 条约束', () => {
    const store = useRecentToolsStore.getState()
    store.clear()
    for (const id of ['a', 'b', 'c', 'd', 'e', 'f', 'g']) {
      useRecentToolsStore.getState().record(id)
    }
    expect(useRecentToolsStore.getState().ids).toEqual(['g', 'f', 'e', 'd', 'c', 'b'])

    // 再次访问已有项时置顶且不重复
    useRecentToolsStore.getState().record('d')
    expect(useRecentToolsStore.getState().ids).toEqual(['d', 'g', 'f', 'e', 'c', 'b'])
    useRecentToolsStore.getState().clear()
    expect(useRecentToolsStore.getState().ids).toEqual([])
  })

  it('全局速搜包含快捷键速查系统指令', () => {
    const hits = searchStudioCommands('快捷键')
    expect(hits.some((h) => h.action === 'open-shortcuts')).toBe(true)
  })
})
