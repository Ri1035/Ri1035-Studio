import JSZip from 'jszip'
import { describe, expect, it } from 'vitest'
import {
  BACKGROUND_GRADIENTS,
  STYLE_PRESETS,
  isPointInRotatedBox,
  snapToCenter,
} from '../engines/collage/lib/render'
import { defaultLongStyle, layoutLong, zipLongParts } from '../engines/collage/lib/longCollage'
import type { PhotoItem } from '../engines/collage/types'

function makeFakePhoto(id: string, width: number, height: number): PhotoItem {
  return {
    id,
    name: `${id}.png`,
    source: {} as CanvasImageSource,
    width,
    height,
    url: '',
    thumb: '',
    size: 1024,
  }
}

describe('拼图工坊 v1.9 引擎与交互几何核心测试', () => {
  it('isPointInRotatedBox 支持任意角度旋转文字精确命中检测', () => {
    // 水平宽 200、高 40，逆时针/顺时针旋转 90° 后变成宽 40、高 200 的竖条
    const box90 = { cx: 300, cy: 300, w: 200, h: 40, rotationDeg: 90 }
    // 上下两端（原左右两端旋转后）应精确命中
    expect(isPointInRotatedBox(300, 385, box90, 0)).toBe(true)
    expect(isPointInRotatedBox(300, 215, box90, 0)).toBe(true)
    // 左右两侧超出 20px 的区域不应误命中
    expect(isPointInRotatedBox(375, 300, box90, 0)).toBe(false)
    expect(isPointInRotatedBox(225, 300, box90, 0)).toBe(false)

    // 45° 对角线末端应命中，垂直对角线外不应命中
    const box45 = { cx: 100, cy: 100, w: 120, h: 20, rotationDeg: 45 }
    expect(isPointInRotatedBox(135, 135, box45, 0)).toBe(true)
    expect(isPointInRotatedBox(135, 65, box45, 0)).toBe(false)
  })

  it('snapToCenter 在阈值内自动吸附画布中线，阈值外保留原坐标', () => {
    const snapped = snapToCenter(0.509, 0.491, 0.016)
    expect(snapped).toEqual({ x: 0.5, y: 0.5, snapX: true, snapY: true })

    const free = snapToCenter(0.32, 0.78, 0.016)
    expect(free).toEqual({ x: 0.32, y: 0.78, snapX: false, snapY: false })

    const onlyX = snapToCenter(0.495, 0.2, 0.016)
    expect(onlyX).toEqual({ x: 0.5, y: 0.2, snapX: true, snapY: false })
  })

  it('layoutLong 精确计算纵向与横向长图（含间距、边距与羽化）', () => {
    const photos = [makeFakePhoto('a', 1000, 500), makeFakePhoto('b', 500, 1000)]

    // 纵向：宽度 800，边距 20 → 内宽 760；a 高 380、b 高 1520，gap 10 → 总高 20 + 380 + 10 + 1520 + 20 = 1950
    const vStyle = { ...defaultLongStyle(), direction: 'vertical' as const, width: 800, margin: 20, gap: 10, feather: 100 }
    const vLayout = layoutLong(photos, vStyle, 800)
    expect(vLayout.width).toBe(800)
    expect(vLayout.height).toBe(1950)
    expect(vLayout.cells[0]).toEqual({ index: 0, x: 20, y: 20, w: 760, h: 380 })
    expect(vLayout.cells[1]).toEqual({ index: 1, x: 20, y: 410, w: 760, h: 1520 })

    // 横向：高度 500，边距 0，gap 20 → a 宽 1000、b 宽 250，总宽 1270
    const hStyle = { ...defaultLongStyle(), direction: 'horizontal' as const, width: 500, margin: 0, gap: 20, feather: 0 }
    const hLayout = layoutLong(photos, hStyle, 500)
    expect(hLayout.height).toBe(500)
    expect(hLayout.width).toBe(1270)
    expect(hLayout.cells[0]).toEqual({ index: 0, x: 0, y: 0, w: 1000, h: 500 })
    expect(hLayout.cells[1]).toEqual({ index: 1, x: 1020, y: 0, w: 250, h: 500 })
  })

  it('zipLongParts 能将多段切片无损打包为完整 ZIP 归档', async () => {
    const parts = [
      { blob: new Blob([new Uint8Array([1, 2, 3, 4])], { type: 'image/png' }), width: 750, height: 5000, part: 1, total: 2 },
      { blob: new Blob([new Uint8Array([5, 6, 7])], { type: 'image/png' }), width: 750, height: 3200, part: 2, total: 2 },
    ]
    const zipBlob = await zipLongParts(parts, 'ri1035-long-test', 'png')
    const parsed = await JSZip.loadAsync(await zipBlob.arrayBuffer())
    const files = Object.keys(parsed.files).sort()
    expect(files).toEqual(['ri1035-long-test_p01of2.png', 'ri1035-long-test_p02of2.png'])
  })

  it('内置渐变背景与一键风格模板数据完整有效', () => {
    expect(BACKGROUND_GRADIENTS.length).toBeGreaterThanOrEqual(6)
    for (const g of BACKGROUND_GRADIENTS) {
      expect(g.id).toBeTruthy()
      expect(g.from).toMatch(/^#[0-9a-fA-F]{6}$/)
      expect(g.to).toMatch(/^#[0-9a-fA-F]{6}$/)
    }
    expect(STYLE_PRESETS.length).toBeGreaterThanOrEqual(6)
    for (const p of STYLE_PRESETS) {
      expect(p.id).toBeTruthy()
      expect(p.name).toBeTruthy()
    }
  })
})
