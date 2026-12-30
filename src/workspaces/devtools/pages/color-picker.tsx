import { useMemo, useState } from 'react'
import { Pipette } from 'lucide-react'
import { CopyButton } from '../../../shared/CopyButton'
import { formatAll, parseColor, readableTextColor, rgbToHex, type RGB } from '../lib/color'

const PALETTE = [
  '#B1E0F6', '#2192EB', '#FAC1D7', '#FF7B95', '#0F172A', '#FFFFFF',
  '#EF4444', '#F97316', '#F59E0B', '#EAB308', '#22C55E', '#10B981',
  '#14B8A6', '#06B6D4', '#3B82F6', '#6366F1', '#8B5CF6', '#EC4899',
  '#64748B', '#334155', '#E2E8F0', '#FEF3C7', '#DCFCE7', '#FCE7F3',
]

const supportsEyeDropper = typeof window !== 'undefined' && 'EyeDropper' in window

interface EyeDropperLike {
  open(): Promise<{ sRGBHex: string }>
}

/** WCAG 2.1 相对亮度与对比度计算 */
function relativeLuminance(rgb: RGB): number {
  const ch = [rgb.r, rgb.g, rgb.b].map((v) => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2]
}

function contrastRatio(a: RGB, b: RGB): number {
  const la = relativeLuminance(a)
  const lb = relativeLuminance(b)
  const [hi, lo] = la >= lb ? [la, lb] : [lb, la]
  return (hi + 0.05) / (lo + 0.05)
}

function mixRgb(a: RGB, b: RGB, weightB: number): RGB {
  const w = Math.max(0, Math.min(1, weightB))
  return {
    r: Math.round(a.r * (1 - w) + b.r * w),
    g: Math.round(a.g * (1 - w) + b.g * w),
    b: Math.round(a.b * (1 - w) + b.b * w),
  }
}

/** 基于当前色生成 10 阶明暗色阶（50–900） */
function buildTonalScale(rgb: RGB): Array<{ step: string; hex: string; text: string }> {
  const white: RGB = { r: 255, g: 255, b: 255 }
  const black: RGB = { r: 10, g: 14, b: 24 }
  const specs: Array<[string, RGB]> = [
    ['50', mixRgb(rgb, white, 0.9)],
    ['100', mixRgb(rgb, white, 0.78)],
    ['200', mixRgb(rgb, white, 0.6)],
    ['300', mixRgb(rgb, white, 0.38)],
    ['400', mixRgb(rgb, white, 0.18)],
    ['500', rgb],
    ['600', mixRgb(rgb, black, 0.18)],
    ['700', mixRgb(rgb, black, 0.36)],
    ['800', mixRgb(rgb, black, 0.56)],
    ['900', mixRgb(rgb, black, 0.74)],
  ]
  return specs.map(([step, c]) => ({
    step,
    hex: rgbToHex(c).toUpperCase(),
    text: readableTextColor(c),
  }))
}

export default function ColorPicker() {
  const [input, setInput] = useState('#2192EB')
  const [message, setMessage] = useState('')

  const rgb: RGB | null = useMemo(() => parseColor(input), [input])

  const wcag = useMemo(() => {
    if (!rgb) return null
    const vsWhite = contrastRatio(rgb, { r: 255, g: 255, b: 255 })
    const vsDark = contrastRatio(rgb, { r: 15, g: 23, b: 42 })
    const grade = (r: number) => (r >= 7 ? 'AAA' : r >= 4.5 ? 'AA' : r >= 3 ? 'AA 大字' : '不足')
    return {
      vsWhite: { ratio: vsWhite.toFixed(2), grade: grade(vsWhite), pass: vsWhite >= 4.5 },
      vsDark: { ratio: vsDark.toFixed(2), grade: grade(vsDark), pass: vsDark >= 4.5 },
    }
  }, [rgb])

  const scale = useMemo(() => (rgb ? buildTonalScale(rgb) : []), [rgb])

  const pickColor = async () => {
    setMessage('')
    if (!supportsEyeDropper) {
      setMessage('当前浏览器不支持屏幕取色（需 Chrome/Edge 105+），可使用下方色板或手动输入。')
      return
    }
    try {
      const EyeDropperCtor = (window as unknown as { EyeDropper?: new () => EyeDropperLike }).EyeDropper
      if (!EyeDropperCtor) {
        setMessage('当前浏览器不支持屏幕取色（需 Chrome/Edge 105+），可使用下方色板或手动输入。')
        return
      }
      const result = await new EyeDropperCtor().open()
      setInput(result.sRGBHex.toUpperCase())
    } catch {
      /* 用户取消取色 */
    }
  }

  return (
    <div className="grid flex-1 gap-6 lg:grid-cols-2">
      <div className="space-y-5">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <span className="mb-2 block text-sm font-bold">当前颜色</span>
            <div className="flex items-center gap-3">
              <input
                type="color"
                value={rgb ? rgbToHex(rgb) : '#000000'}
                onChange={(e) => setInput(e.target.value.toUpperCase())}
                className="h-12 w-20 cursor-pointer rounded-xl border border-[var(--sk-border-strong)] p-1"
                aria-label="选择颜色"
              />
              <span
                className="h-12 w-12 rounded-xl border border-[var(--sk-border-strong)]"
                style={{ backgroundColor: rgb ? rgbToHex(rgb) : '#000000' }}
                aria-hidden
              />
            </div>
          </div>
          <button
            type="button"
            onClick={pickColor}
            className="inline-flex items-center gap-2 rounded-xl border border-transparent bg-[#2192EB] px-4 py-3 text-sm font-bold text-white transition-colors hover:bg-[#177FD1]"
          >
            <Pipette size={15} />
            屏幕取色
          </button>
          {rgb && <CopyButton text={rgbToHex(rgb).toUpperCase()} label="复制 HEX" />}
        </div>

        <div>
          <label className="mb-2 block text-sm font-bold" htmlFor="cp-input">
            颜色值（支持 HEX / RGB / HSL / HSV）
          </label>
          <input
            id="cp-input"
            value={input}
            onChange={(e) => {
              const v = e.target.value
              setInput(v)
              setMessage(v.trim() && !parseColor(v) ? '无法识别，支持 HEX / RGB / HSL / HSV 等格式' : '')
            }}
            spellCheck={false}
            className="w-full rounded-xl border border-[var(--sk-border-strong)] p-3 font-mono text-sm outline-none focus:border-[#2192EB]"
          />
          {message && <p className="mt-1 text-xs font-bold text-red-600">{message}</p>}
        </div>

        {wcag && rgb && (
          <div className="space-y-2">
            <span className="block text-sm font-bold">WCAG 2.1 可读性对比度检查</span>
            <div className="grid grid-cols-2 gap-3">
              <div
                className="flex items-center justify-between rounded-xl border border-[var(--sk-border-strong)] px-3.5 py-3"
                style={{ backgroundColor: rgbToHex(rgb), color: '#FFFFFF' }}
              >
                <span className="text-xs font-bold">配白字</span>
                <span className="font-mono text-xs font-bold">
                  {wcag.vsWhite.ratio}:1 · {wcag.vsWhite.grade}
                </span>
              </div>
              <div
                className="flex items-center justify-between rounded-xl border border-[var(--sk-border-strong)] px-3.5 py-3"
                style={{ backgroundColor: rgbToHex(rgb), color: '#0F172A' }}
              >
                <span className="text-xs font-bold">配深字</span>
                <span className="font-mono text-xs font-bold">
                  {wcag.vsDark.ratio}:1 · {wcag.vsDark.grade}
                </span>
              </div>
            </div>
          </div>
        )}

        <div>
          <span className="mb-2 block text-sm font-bold">常用色板</span>
          <div className="grid grid-cols-8 gap-2 sm:grid-cols-12">
            {PALETTE.map((hex) => {
              const active = rgb ? rgbToHex(rgb).toLowerCase() === hex.toLowerCase() : false
              return (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setInput(hex.toUpperCase())}
                  title={hex}
                  aria-label={`选择颜色 ${hex}`}
                  className={[
                    'aspect-square rounded-lg border-2 transition-transform hover:scale-110',
                    active ? 'border-[#2192EB] ring-2 ring-[#2192EB]' : 'border-black/15',
                  ].join(' ')}
                  style={{ backgroundColor: hex }}
                />
              )
            })}
          </div>
        </div>
      </div>

      <div className="space-y-5">
        {rgb && (
          <div
            className="rounded-xl border border-[var(--sk-border-strong)] p-4"
            style={{ backgroundColor: rgbToHex(rgb), color: readableTextColor(rgb) }}
          >
            <div className="grid gap-2.5 sm:grid-cols-2">
              {Object.entries(formatAll(rgb)).map(([name, value]) => (
                <div key={name} className="flex items-center justify-between gap-2">
                  <span className="text-xs font-black uppercase tracking-widest opacity-70">{name}</span>
                  <span className="break-all font-mono text-xs font-bold">{value}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {scale.length > 0 && (
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-sm font-bold">10 阶明暗色阶（点击色块切换）</span>
              <CopyButton
                text={scale.map((s) => `--color-${s.step}: ${s.hex};`).join('\n')}
                label="复制 CSS 变量"
              />
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {scale.map((s) => (
                <button
                  key={s.step}
                  type="button"
                  onClick={() => setInput(s.hex)}
                  className="flex flex-col items-start justify-between rounded-xl border border-[var(--sk-border)] p-2.5 text-left transition-transform hover:-translate-y-0.5"
                  style={{ backgroundColor: s.hex, color: s.text, minHeight: 62 }}
                >
                  <span className="text-[11px] font-bold opacity-80">{s.step}</span>
                  <span className="font-mono text-[11px] font-bold">{s.hex}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
