import type { WatermarkPosition } from '../../../../engines/photo/core/types'
import type { PanelProps } from './common'

const POSITIONS: { id: WatermarkPosition; label: string }[] = [
  { id: 'tl', label: '左上' },
  { id: 'tr', label: '右上' },
  { id: 'bl', label: '左下' },
  { id: 'br', label: '右下' },
  { id: 'center', label: '居中' },
]

const WM_PRESET_COLORS = [
  { hex: '#FFFFFF', label: '纯白' },
  { hex: '#142033', label: '深墨' },
  { hex: '#2192EB', label: '晴蓝' },
  { hex: '#B1E0F6', label: '浅晴' },
  { hex: '#FF7B95', label: '樱粉' },
  { hex: '#F59E0B', label: '暖金' },
] as const

/** 文字水印 */
export function WatermarkPanel({ settings, onChange }: PanelProps) {
  return (
    <div className="panel">
      <div className="field">
        <span className="field-label">水印文字</span>
        <input
          className="glass-input"
          style={{ width: '100%' }}
          type="text"
          placeholder="输入水印内容…"
          value={settings.wmText}
          onChange={(e) => onChange({ wmText: e.target.value })}
        />
      </div>
      <div className="field">
        <span className="field-label">位置</span>
        <div className="preset-row">
          {POSITIONS.map((p) => (
            <button
              key={p.id}
              type="button"
              className={`preset-chip${settings.wmPosition === p.id ? ' active' : ''}`}
              onClick={() => onChange({ wmPosition: p.id })}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>
      <div className="field">
        <div className="field-head">
          <span className="field-label">字号（占图片宽度）</span>
          <span className="range-value">{settings.wmSizeRatio}%</span>
        </div>
        <input
          className="glass-range"
          type="range"
          min={1}
          max={20}
          value={settings.wmSizeRatio}
          onChange={(e) => onChange({ wmSizeRatio: Number(e.target.value) })}
        />
      </div>
      <div className="field">
        <div className="field-head">
          <span className="field-label">透明度</span>
          <span className="range-value">{settings.wmOpacity}%</span>
        </div>
        <input
          className="glass-range"
          type="range"
          min={5}
          max={100}
          value={settings.wmOpacity}
          onChange={(e) => onChange({ wmOpacity: Number(e.target.value) })}
        />
      </div>
      <div className="field">
        <div className="field-head">
          <span className="field-label">文字颜色</span>
          <span className="range-value">{settings.wmColor.toUpperCase()}</span>
        </div>
        <div className="wm-color-bar">
          <label className="wm-color-well" title="点击自选任意颜色">
            <input
              type="color"
              value={settings.wmColor}
              onChange={(e) => onChange({ wmColor: e.target.value })}
            />
            <span style={{ background: settings.wmColor }} />
          </label>
          <div className="wm-color-swatches">
            {WM_PRESET_COLORS.map((c) => (
              <button
                key={c.hex}
                type="button"
                className={`wm-color-dot${settings.wmColor.toUpperCase() === c.hex ? ' is-active' : ''}`}
                style={{ background: c.hex }}
                title={`${c.label} (${c.hex})`}
                aria-label={`${c.label} (${c.hex})`}
                onClick={() => onChange({ wmColor: c.hex })}
              />
            ))}
          </div>
        </div>
      </div>
      <div className="field">
        <div className="field-head">
          <span className="field-label">边距（占图片宽度）</span>
          <span className="range-value">{settings.wmMarginRatio}%</span>
        </div>
        <input
          className="glass-range"
          type="range"
          min={1}
          max={10}
          value={settings.wmMarginRatio}
          onChange={(e) => onChange({ wmMarginRatio: Number(e.target.value) })}
        />
      </div>
    </div>
  )
}
