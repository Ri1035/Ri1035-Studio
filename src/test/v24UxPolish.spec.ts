import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { VIDEO_CATEGORY_ORDER, VIDEO_WORKBENCHES } from '../engines/video/data/workbenches'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')

describe('v2.4 拉链防误选、音频分组置顶与个人主页粒子特效验证', () => {
  it('音视频工坊将音频工具置顶于格式转换上方，顺序严格一致', () => {
    expect(VIDEO_CATEGORY_ORDER).toEqual(['audio', 'convert', 'video'])

    const audioIdx = VIDEO_WORKBENCHES.map((w, i) => (w.category === 'audio' ? i : -1)).filter((i) => i >= 0)
    const convertIdx = VIDEO_WORKBENCHES.map((w, i) => (w.category === 'convert' ? i : -1)).filter((i) => i >= 0)
    expect(audioIdx.length).toBeGreaterThan(0)
    expect(convertIdx.length).toBeGreaterThan(0)
    expect(Math.max(...audioIdx)).toBeLessThan(Math.min(...convertIdx))

    const workbenchSrc = fs.readFileSync(
      path.join(root, 'src/workspaces/video/components/VideoWorkbench.tsx'),
      'utf8',
    )
    expect(workbenchSrc).toContain('VIDEO_CATEGORY_ORDER')
    const audioPillPos = workbenchSrc.indexOf("{ id: 'audio', label: '音频' }")
    const convertPillPos = workbenchSrc.indexOf("{ id: 'convert', label: '转换' }")
    expect(audioPillPos).toBeGreaterThan(0)
    expect(convertPillPos).toBeGreaterThan(audioPillPos)
  })

  it('矢量拉链对比与主页分屏拉链已移除可误选纯文本符号并阻止拖拽选区', () => {
    const viewportSrc = fs.readFileSync(path.join(root, 'src/workspaces/vector/VectorViewport.tsx'), 'utf8')
    expect(viewportSrc).not.toContain('>⇄<')
    expect(viewportSrc).toContain('MoveHorizontal')
    expect(viewportSrc).toContain('draggable={false}')
    expect(viewportSrc).toContain('e.preventDefault()')

    const homeSrc = fs.readFileSync(path.join(root, 'src/workspaces/home/HomeWorkspace.tsx'), 'utf8')
    expect(homeSrc).not.toContain('<span>◀</span>')
    expect(homeSrc).toContain('MoveHorizontal')

    const studioCss = fs.readFileSync(path.join(root, 'src/design-system/studio.css'), 'utf8')
    expect(studioCss).toMatch(/\.sk-split-stage[\s\S]*?user-select:\s*none/)
    expect(studioCss).toMatch(/\.sk-split-handle[\s\S]*?user-select:\s*none/)

    const homeCss = fs.readFileSync(path.join(root, 'src/workspaces/home/home.css'), 'utf8')
    expect(homeCss).toMatch(/\.ws-pg-compare[\s\S]*?user-select:\s*none/)
  })

  it('个人主页挂载了自适应晴蓝樱粉粒子画布并包含降动效与后台暂停守护', () => {
    const homeSrc = fs.readFileSync(path.join(root, 'src/workspaces/home/HomeWorkspace.tsx'), 'utf8')
    expect(homeSrc).toContain('HomeParticlesCanvas')

    const particlesSrc = fs.readFileSync(
      path.join(root, 'src/workspaces/home/HomeParticlesCanvas.tsx'),
      'utf8',
    )
    expect(particlesSrc).toContain('prefers-reduced-motion: reduce')
    expect(particlesSrc).toContain('visibilitychange')
    expect(particlesSrc).toContain('pointermove')
    expect(particlesSrc).toContain('pointerdown')
  })
})
