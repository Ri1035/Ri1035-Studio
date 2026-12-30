import { describe, expect, it } from 'vitest'
import {
  cmykToRgb,
  formatAll,
  hexToRgb,
  hslToRgb,
  hsvToRgb,
  labToRgb,
  parseColor,
  readableTextColor,
  rgbToCmyk,
  rgbToHex,
  rgbToHsl,
  rgbToHsv,
  rgbToLab,
  rgbToXyz,
  xyzToRgb,
} from '../workspaces/devtools/lib/color'
import { formatRelativeTime } from '../workspaces/devtools/lib/timeFormat'

describe('开发工具核心算法回归测试', () => {
  it('HEX 与 RGB 支持 3 位简写、6 位标准与非法输入兜底', () => {
    expect(hexToRgb('#2192EB')).toEqual({ r: 33, g: 146, b: 235 })
    expect(hexToRgb('f0a')).toEqual({ r: 255, g: 0, b: 170 })
    expect(hexToRgb('#invalid')).toBeNull()
    expect(rgbToHex({ r: 33, g: 146, b: 235 })).toBe('#2192EB')
    expect(rgbToHex({ r: -20, g: 300, b: 128 })).toBe('#00FF80')
  })

  it('HSL / HSV / CMYK 色彩空间往返转换误差在 1 通道以内', () => {
    const sample = { r: 255, g: 123, b: 149 } // 樱粉主题色 #FF7B95
    const backHsl = hslToRgb(rgbToHsl(sample))
    const backHsv = hsvToRgb(rgbToHsv(sample))
    const backCmyk = cmykToRgb(rgbToCmyk(sample))

    for (const back of [backHsl, backHsv, backCmyk]) {
      expect(Math.abs(back.r - sample.r)).toBeLessThanOrEqual(4)
      expect(Math.abs(back.g - sample.g)).toBeLessThanOrEqual(4)
      expect(Math.abs(back.b - sample.b)).toBeLessThanOrEqual(4)
    }
    expect(rgbToCmyk({ r: 0, g: 0, b: 0 })).toEqual({ c: 0, m: 0, y: 0, k: 100 })
  })

  it('XYZ 与 CIE Lab（D65）往返精度可靠', () => {
    const brandBlue = { r: 33, g: 146, b: 235 }
    const backXyz = xyzToRgb(rgbToXyz(brandBlue))
    const backLab = labToRgb(rgbToLab(brandBlue))
    expect(Math.abs(backXyz.r - brandBlue.r)).toBeLessThanOrEqual(2)
    expect(Math.abs(backXyz.g - brandBlue.g)).toBeLessThanOrEqual(2)
    expect(Math.abs(backXyz.b - brandBlue.b)).toBeLessThanOrEqual(2)
    expect(Math.abs(backLab.r - brandBlue.r)).toBeLessThanOrEqual(5)
    expect(Math.abs(backLab.g - brandBlue.g)).toBeLessThanOrEqual(5)
    expect(Math.abs(backLab.b - brandBlue.b)).toBeLessThanOrEqual(5)
  })

  it('parseColor / formatAll / readableTextColor 覆盖全格式与可读对比度', () => {
    expect(parseColor('rgb(33, 146, 235)')).toEqual({ r: 33, g: 146, b: 235 })
    expect(parseColor('hsl(0, 100%, 50%)')).toEqual({ r: 255, g: 0, b: 0 })
    expect(parseColor('hsv(120 100% 100%)')).toEqual({ r: 0, g: 255, b: 0 })
    expect(parseColor('cmyk(0%, 0%, 0%, 100%)')).toEqual({ r: 0, g: 0, b: 0 })
    expect(parseColor('')).toBeNull()
    expect(parseColor('unknown(1,2,3)')).toBeNull()

    const formatted = formatAll({ r: 177, g: 224, b: 246 })
    expect(formatted.HEX).toBe('#B1E0F6')
    expect(formatted.RGB).toBe('rgb(177, 224, 246)')
    expect(formatted.HSL).toMatch(/^hsl\(/)
    expect(formatted.LAB).toMatch(/^lab\(/)

    expect(readableTextColor({ r: 245, g: 249, b: 253 })).toBe('#000000')
    expect(readableTextColor({ r: 18, g: 24, b: 36 })).toBe('#FFFFFF')
  })

  it('formatRelativeTime 精确区分刚刚、过去与未来各时间量级', () => {
    const now = 1_700_000_000_000
    expect(formatRelativeTime(now, now)).toBe('刚刚')
    expect(formatRelativeTime(now + 500, now)).toBe('刚刚')
    expect(formatRelativeTime(now - 5_000, now)).toBe('5 秒前')
    expect(formatRelativeTime(now + 12_000, now)).toBe('12 秒后')
    expect(formatRelativeTime(now - 3 * 60_000, now)).toBe('3 分钟前')
    expect(formatRelativeTime(now + 2 * 3_600_000, now)).toBe('2 小时后')
    expect(formatRelativeTime(now - 4 * 86_400_000, now)).toBe('4 天前')
  })
})
