import { RotateCcw } from 'lucide-react'
import type { PanelProps } from './common'

const FILTER_PRESETS = [
  { id: 'orig', label: '原图', b: 100, c: 100, s: 100, blur: 0 },
  { id: 'bright', label: '通透提亮', b: 110, c: 108, s: 112, blur: 0 },
  { id: 'sky', label: '晴蓝日系', b: 106, c: 96, s: 118, blur: 0 },
  { id: 'pink', label: '柔粉胶片', b: 108, c: 92, s: 88, blur: 0 },
  { id: 'warm', label: '复古暖调', b: 102, c: 114, s: 82, blur: 0 },
  { id: 'bw', label: '黑白高对比', b: 104, c: 126, s: 0, blur: 0 },
] as const

function Tune({
  label,
  value,
  min,
  max,
  lowLabel,
  highLabel,
  onChange,
}: {
  label: string
  value: number
  min: number
  max: number
  lowLabel: string
  highLabel: string
  onChange: (v: number) => void
}) {
  const mark = value < 100 ? lowLabel : value > 100 ? highLabel : '原图'
  return (
    <div className="field">
      <div className="field-head">
        <span className="field-label">{label}</span>
        <span className="range-value">
          {value}% {value !== 100 && <small className="range-mark">{mark}</small>}
        </span>
      </div>
      <input
        className="glass-range"
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  )
}

/** 图片滤镜：6 套一键风格预设 + 细粒度滑杆（左侧画布实时预览 + 按住对比原图） */
export function FilterPanel({ settings, onChange }: PanelProps) {
  const isModified =
    settings.ftBrightness !== 100 ||
    settings.ftContrast !== 100 ||
    settings.ftSaturation !== 100 ||
    settings.ftBlur !== 0

  return (
    <div className="panel">
      <div className="field">
        <span className="field-label">快捷风格预设</span>
        <div className="preset-row">
          {FILTER_PRESETS.map((p) => {
            const active =
              settings.ftBrightness === p.b &&
              settings.ftContrast === p.c &&
              settings.ftSaturation === p.s &&
              settings.ftBlur === p.blur
            return (
              <button
                key={p.id}
                type="button"
                className={`preset-chip${active ? ' active' : ''}`}
                onClick={() =>
                  onChange({
                    ftBrightness: p.b,
                    ftContrast: p.c,
                    ftSaturation: p.s,
                    ftBlur: p.blur,
                  })
                }
              >
                {p.label}
              </button>
            )
          })}
        </div>
      </div>

      <Tune
        label="亮度"
        value={settings.ftBrightness}
        min={50}
        max={150}
        lowLabel="偏暗"
        highLabel="偏亮"
        onChange={(ftBrightness) => onChange({ ftBrightness })}
      />
      <Tune
        label="对比度"
        value={settings.ftContrast}
        min={50}
        max={150}
        lowLabel="柔和"
        highLabel="增强"
        onChange={(ftContrast) => onChange({ ftContrast })}
      />
      <Tune
        label="饱和度"
        value={settings.ftSaturation}
        min={0}
        max={200}
        lowLabel="淡雅"
        highLabel="鲜艳"
        onChange={(ftSaturation) => onChange({ ftSaturation })}
      />
      <div className="field">
        <div className="field-head">
          <span className="field-label">模糊半径</span>
          <span className="range-value">{settings.ftBlur}px</span>
        </div>
        <input
          className="glass-range"
          type="range"
          min={0}
          max={20}
          value={settings.ftBlur}
          onChange={(e) => onChange({ ftBlur: Number(e.target.value) })}
        />
      </div>
      {isModified && (
        <button
          type="button"
          className="glossy-btn secondary small"
          onClick={() =>
            onChange({ ftBrightness: 100, ftContrast: 100, ftSaturation: 100, ftBlur: 0 })
          }
        >
          <RotateCcw size={13} /> 重置滤镜参数
        </button>
      )}
      <div className="field">
        <span className="field-note">
          拖动滑杆可在左侧画布实时预览效果，长按画布顶部「按住对比原图」可瞬时查看原图。
        </span>
      </div>
    </div>
  )
}
