import { describe, expect, it } from 'vitest'
import { computePrintDimension, resizeCropPctRect } from '../engines/photo/core/cropBoxMath'

describe('8 控点裁剪框数学引擎与 DPI 物理尺寸换算', () => {
  it('平移选区不会越出 [0, 100] 画布边界', () => {
    const movedRight = resizeCropPctRect({ x: 10, y: 10, w: 50, h: 40 }, 'move', 80, 90, null, 1)
    expect(movedRight).toEqual({ x: 50, y: 60, w: 50, h: 40 })

    const movedLeft = resizeCropPctRect({ x: 10, y: 10, w: 50, h: 40 }, 'move', -40, -30, null, 1)
    expect(movedLeft).toEqual({ x: 0, y: 0, w: 50, h: 40 })
  })

  it('自由比例下四角与四边控点独立缩放且遵守最小尺寸', () => {
    const se = resizeCropPctRect({ x: 10, y: 10, w: 40, h: 40 }, 'se', 20, -10, null, 1.5)
    expect(se).toEqual({ x: 10, y: 10, w: 60, h: 30 })

    const nwMin = resizeCropPctRect({ x: 10, y: 10, w: 20, h: 20 }, 'nw', 50, 50, null, 1)
    expect(nwMin.w).toBeGreaterThanOrEqual(8)
    expect(nwMin.h).toBeGreaterThanOrEqual(8)
    expect(nwMin.x + nwMin.w).toBe(30)
    expect(nwMin.y + nwMin.h).toBe(30)
  })

  it('锁定 1:1 比例在 2:1 横图上保持真实像素 1:1 且不越界', () => {
    // 2:1 横图上 1:1 像素框在百分比坐标系中满足 w / h = 1 / 2 = 0.5
    const next = resizeCropPctRect({ x: 25, y: 0, w: 30, h: 60 }, 'se', 10, 5, 1, 2)
    expect(next.x).toBe(25)
    expect(next.y).toBe(0)
    expect(next.w).toBe(40)
    expect(next.h).toBe(80)
    expect(next.x + next.w).toBeLessThanOrEqual(100)
    expect(next.y + next.h).toBeLessThanOrEqual(100)
  })

  it('按 DPI 精确换算打印物理尺寸并匹配常见相纸/纸张', () => {
    // 2480 × 3508 px @ 300 DPI = 标准 A4 (21.0 × 29.7 cm)
    const a4 = computePrintDimension(2480, 3508, 300)
    expect(a4).not.toBeNull()
    expect(a4!.label).toBe('21.0 × 29.7 cm')
    expect(a4!.paperHint).toBe('接近 A4 纸张')

    // 1200 × 1800 px @ 300 DPI = 标准 6 寸照片 (10.2 × 15.2 cm)
    const sixInch = computePrintDimension(1200, 1800, 300)
    expect(sixInch?.paperHint).toBe('接近 6 寸照片')
  })
})
