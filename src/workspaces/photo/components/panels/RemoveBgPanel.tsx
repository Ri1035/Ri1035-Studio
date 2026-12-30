import { useEffect, useState } from 'react'
import { isAiModelCached } from '../../../../engines/ai/ai-matte.js'
import type { PanelProps } from './common'

const QUICK_SOLIDS = [
  { label: '纯白', hex: '#ffffff' },
  { label: '证件蓝', hex: '#2192eb' },
  { label: '证件红', hex: '#d93025' },
  { label: '浅灰', hex: '#e8eff7' },
  { label: '深蓝', hex: '#142033' },
] as const

const QUICK_GRADIENTS = [
  { label: '晴蓝樱粉', c1: '#b1e0f6', c2: '#fac1d7' },
  { label: '海空晴蓝', c1: '#2192eb', c2: '#b1e0f6' },
  { label: '珊瑚晚霞', c1: '#ff7b95', c2: '#fac1d7' },
] as const

/** 智能抠图 / 背景替换（复用全站统一 R2 IS-Net 模型缓存 + 快捷换底色板） */
export function RemoveBgPanel({ settings, onChange }: PanelProps) {
  const replace = settings.rbAction === 'replace'
  const [cached, setCached] = useState<boolean | null>(null)

  useEffect(() => {
    let active = true
    void isAiModelCached()
      .then((ok) => {
        if (active) setCached(ok)
      })
      .catch(() => {
        if (active) setCached(false)
      })
    return () => {
      active = false
    }
  }, [])

  return (
    <div className="panel">
      <div className="field">
        <span className="field-label">处理方式</span>
        <div className="preset-row">
          <button
            type="button"
            className={`preset-chip${!replace ? ' active' : ''}`}
            onClick={() => onChange({ rbAction: 'cutout' })}
          >
            自动抠图（透明背景）
          </button>
          <button
            type="button"
            className={`preset-chip${replace ? ' active' : ''}`}
            onClick={() => onChange({ rbAction: 'replace' })}
          >
            背景替换
          </button>
        </div>
      </div>

      {replace && (
        <>
          <div className="field">
            <span className="field-label">背景类型</span>
            <div className="preset-row">
              <button
                type="button"
                className={`preset-chip${settings.rbBgType === 'color' ? ' active' : ''}`}
                onClick={() => onChange({ rbBgType: 'color' })}
              >
                纯色
              </button>
              <button
                type="button"
                className={`preset-chip${settings.rbBgType === 'gradient' ? ' active' : ''}`}
                onClick={() => onChange({ rbBgType: 'gradient' })}
              >
                渐变
              </button>
            </div>
          </div>

          {settings.rbBgType === 'color' ? (
            <div className="field">
              <span className="field-label">背景颜色</span>
              <div className="preset-row">
                {QUICK_SOLIDS.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    className={`preset-chip swatch-chip${settings.rbColor.toLowerCase() === c.hex ? ' active' : ''}`}
                    onClick={() => onChange({ rbColor: c.hex })}
                  >
                    <i style={{ background: c.hex }} />
                    {c.label}
                  </button>
                ))}
              </div>
              <input
                className="glass-input"
                style={{ width: 64, padding: 4, marginTop: 4 }}
                type="color"
                value={settings.rbColor}
                onChange={(e) => onChange({ rbColor: e.target.value })}
              />
            </div>
          ) : (
            <>
              <div className="field">
                <span className="field-label">常用渐变</span>
                <div className="preset-row">
                  {QUICK_GRADIENTS.map((g) => (
                    <button
                      key={g.label}
                      type="button"
                      className={`preset-chip swatch-chip${
                        settings.rbGradient1.toLowerCase() === g.c1 &&
                        settings.rbGradient2.toLowerCase() === g.c2
                          ? ' active'
                          : ''
                      }`}
                      onClick={() => onChange({ rbGradient1: g.c1, rbGradient2: g.c2 })}
                    >
                      <i style={{ background: `linear-gradient(135deg, ${g.c1}, ${g.c2})` }} />
                      {g.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="input-row">
                <div className="field">
                  <span className="field-label">渐变起点</span>
                  <input
                    className="glass-input"
                    style={{ width: 60, padding: 4 }}
                    type="color"
                    value={settings.rbGradient1}
                    onChange={(e) => onChange({ rbGradient1: e.target.value })}
                  />
                </div>
                <div className="field">
                  <span className="field-label">渐变终点</span>
                  <input
                    className="glass-input"
                    style={{ width: 60, padding: 4 }}
                    type="color"
                    value={settings.rbGradient2}
                    onChange={(e) => onChange({ rbGradient2: e.target.value })}
                  />
                </div>
              </div>
              <div className="field">
                <span className="field-label">渐变方向</span>
                <div className="preset-row">
                  <button
                    type="button"
                    className={`preset-chip${settings.rbDirection === 'vertical' ? ' active' : ''}`}
                    onClick={() => onChange({ rbDirection: 'vertical' })}
                  >
                    上下
                  </button>
                  <button
                    type="button"
                    className={`preset-chip${settings.rbDirection === 'horizontal' ? ' active' : ''}`}
                    onClick={() => onChange({ rbDirection: 'horizontal' })}
                  >
                    左右
                  </button>
                </div>
              </div>
            </>
          )}
        </>
      )}

      <div className="field">
        <span className="field-note">
          复用全站统一自建 R2 的 IS-Net INT8 模型（Apache-2.0 · 42.4 MB），与矢量去背景、图标生成共用同一份本地浏览器缓存，绝不上传原图。
          {cached === true
            ? ' 当前状态：已缓存，可直接离线批量抠图。'
            : ' 首次使用时按需加载，也可在顶栏「模型与外观」提前预下载。'}
        </span>
      </div>
    </div>
  )
}
