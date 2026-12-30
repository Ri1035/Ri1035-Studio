import { Field, NumberInput, Segmented, Slider, Switch } from './ui/Controls'
import { useI18n } from '../i18n'
import type { CollageStore } from '../hooks/useCollage'
import { DEFAULT_STYLE } from '../hooks/useCollage'
import { BACKGROUND_GRADIENTS, BASE_WIDTH, STYLE_PRESETS } from '../../../engines/collage/lib/render'
import type { CanvasBgType } from '../../../engines/collage/types'

const RATIOS: { value: string; label: string; sub?: string; i18nKey?: string }[] = [
  { value: 'auto', label: '自动', i18nKey: 'ratioAuto' },
  { value: '1/1', label: '1:1', sub: '朋友圈', i18nKey: 'ratio11' },
  { value: '3/4', label: '3:4', sub: '小红书', i18nKey: 'ratio34' },
  { value: '9/16', label: '9:16', sub: '壁纸', i18nKey: 'ratio916' },
  { value: '4/3', label: '4:3', sub: '摄影', i18nKey: 'ratio43' },
  { value: '16/9', label: '16:9', sub: '横屏', i18nKey: 'ratio169' },
  { value: '2.35/1', label: '2.35:1', sub: '公众号', i18nKey: 'ratio235' },
  { value: 'custom', label: '自定义', i18nKey: 'ratioCustom' },
]

const PRESET_COLORS = ['#ffffff', '#faf7f2', '#111827', '#0f172a', '#b1e0f6', '#fac1d7', '#d9f99d', 'transparent']

export function StylePanel({ store }: { store: CollageStore }) {
  const { t } = useI18n()
  const { style, setStyle, origGrid } = store
  const origMode = origGrid.enabled
  const bgType: CanvasBgType = style.bgType ?? 'solid'

  return (
    <>
      {/* 一键风格模板 */}
      <section>
        <div className="section-title">{t('stylePresetTitle')}</div>
        <div className="style-preset-grid">
          {STYLE_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className="style-preset-card"
              onClick={() => setStyle(preset.patch)}
              title={preset.desc}
            >
              <span className="style-preset-dot" style={{ background: preset.swatch }} />
              <span className="style-preset-meta">
                <strong>{preset.name}</strong>
                <span>{preset.desc}</span>
              </span>
            </button>
          ))}
        </div>
      </section>

      <div className="divider" />

      <section>
        <div className="section-title">{t('canvasRatio')}</div>
        <div className="ratio-row">
          {RATIOS.map((r) => (
            <button
              key={r.value}
              type="button"
              className={`ratio-btn${style.ratio === r.value ? ' is-active' : ''}${r.sub ? ' has-sub' : ''}`}
              onClick={() => setStyle({ ratio: r.value })}
              aria-pressed={style.ratio === r.value}
            >
              <span>{r.i18nKey ? t(r.i18nKey) : r.label}</span>
              {r.sub && <small className="ratio-sub">{r.sub}</small>}
            </button>
          ))}
        </div>
        {origMode && (
          <div className="field-hint" style={{ marginTop: 8 }}>
            {t('ratioByOriginal')}
          </div>
        )}
        {style.ratio === 'custom' && (
          <div className="field" style={{ marginTop: 12 }}>
            <div className="field-head">
              <span className="field-label">{t('customSize')}</span>
              <span className="field-value">
                {style.customWidth || 1600} × {style.customHeight || 900}px
              </span>
            </div>
            <div className="custom-size-row">
              <NumberInput
                value={style.customWidth || 1600}
                min={100}
                max={8000}
                onChange={(v) => setStyle({ customWidth: v })}
              />
              <span className="custom-size-x">×</span>
              <NumberInput
                value={style.customHeight || 900}
                min={100}
                max={8000}
                onChange={(v) => setStyle({ customHeight: v })}
              />
            </div>
            <div className="field-hint" style={{ marginTop: 6 }}>
              {t('customSizeHint')}
            </div>
          </div>
        )}
      </section>

      <div className="divider" />

      <section>
        <div className="seamless-head">
          <div>
            <div className="field-label" style={{ fontWeight: 600 }}>
              {t('seamlessMode')}
            </div>
            <div className="field-hint" style={{ marginTop: 4 }}>
              {t('seamlessHint')}
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={style.seamless}
            className={`switch${style.seamless ? ' is-on' : ''}`}
            onClick={() => {
              setStyle({ seamless: !style.seamless })
            }}
          />
        </div>
        {style.seamless && (
          <div className="seamless-on-tip">
            <span className="pill pill-accent">{t('seamlessModeOn')}</span>
            <span className="field-hint">{t('seamlessOffHint')}</span>
          </div>
        )}
      </section>

      <div className="divider" />

      <Field label={t('margin')} value={style.seamless ? '0px' : `${style.margin}px`}>
        <Slider
          value={style.seamless ? 0 : style.margin}
          min={0}
          max={120}
          disabled={style.seamless}
          onChange={(v) => setStyle({ margin: v })}
        />
      </Field>

      <Field label={t('gap')} value={style.seamless ? '0px' : `${style.gap}px`}>
        <Slider
          value={style.seamless ? 0 : style.gap}
          min={0}
          max={80}
          disabled={style.seamless}
          onChange={(v) => setStyle({ gap: v })}
        />
      </Field>

      <Field label={t('radius')} value={style.seamless ? '0px' : `${style.radius}px`}>
        <Slider
          value={style.seamless ? 0 : style.radius}
          min={0}
          max={120}
          disabled={style.seamless}
          onChange={(v) => setStyle({ radius: v })}
        />
      </Field>

      <Field label={t('cardShadow')} value={style.seamless ? '0px' : `${style.cardShadow ?? 0}px`}>
        <Slider
          value={style.seamless ? 0 : (style.cardShadow ?? 0)}
          min={0}
          max={40}
          disabled={style.seamless}
          onChange={(v) => setStyle({ cardShadow: v })}
        />
      </Field>

      <div className="divider" />

      <section>
        <div className="section-title">{t('bgModeTitle')}</div>
        <Segmented<CanvasBgType>
          value={bgType}
          onChange={(next) => setStyle({ bgType: next, transparent: false })}
          options={[
            { value: 'solid', label: t('bgModeSolid') },
            { value: 'gradient', label: t('bgModeGradient') },
            { value: 'blur', label: t('bgModeBlur') },
          ]}
        />

        {bgType === 'solid' && (
          <div style={{ marginTop: 10 }}>
            <div className="color-row">
              <input
                className="swatch"
                type="color"
                value={style.background}
                onChange={(e) => setStyle({ background: e.target.value, transparent: false, bgType: 'solid' })}
                aria-label={t('background')}
              />
              <input
                className="text-input"
                value={style.background.toUpperCase()}
                onChange={(e) => {
                  const v = e.target.value.trim()
                  if (/^#[0-9a-fA-F]{0,6}$/.test(v)) setStyle({ background: v, transparent: false, bgType: 'solid' })
                }}
              />
            </div>
            <div className="preset-colors" style={{ marginTop: 10 }}>
              {PRESET_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  className={`preset-color${!style.transparent && style.background === c ? ' is-active' : ''}`}
                  style={
                    c === 'transparent'
                      ? {
                          backgroundImage:
                            'linear-gradient(45deg,#e2e8f0 25%,transparent 25%,transparent 75%,#e2e8f0 75%),linear-gradient(45deg,#e2e8f0 25%,#fff 25%,#fff 75%,#e2e8f0 75%)',
                          backgroundSize: '8px 8px',
                          backgroundPosition: '0 0, 4px 4px',
                        }
                      : { background: c }
                  }
                  onClick={() =>
                    c === 'transparent'
                      ? setStyle({ transparent: true })
                      : setStyle({ background: c, transparent: false, bgType: 'solid' })
                  }
                  title={c}
                />
              ))}
            </div>
          </div>
        )}

        {bgType === 'gradient' && (
          <div className="gradient-grid" style={{ marginTop: 10 }}>
            {BACKGROUND_GRADIENTS.map((g) => (
              <button
                key={g.id}
                type="button"
                className={`gradient-chip${!style.transparent && style.bgGradient === g.id ? ' is-active' : ''}`}
                onClick={() => setStyle({ bgType: 'gradient', bgGradient: g.id, transparent: false })}
              >
                <span className="gradient-swatch" style={{ background: g.css }} />
                <span>{g.name}</span>
              </button>
            ))}
          </div>
        )}

        {bgType === 'blur' && (
          <div style={{ marginTop: 10 }}>
            <Field label={t('bgBlurAmount')} value={`${style.bgBlurAmount ?? 28}px`}>
              <Slider
                value={style.bgBlurAmount ?? 28}
                min={6}
                max={72}
                step={2}
                onChange={(bgBlurAmount) => setStyle({ bgBlurAmount, bgType: 'blur', transparent: false })}
              />
            </Field>
            <div className="field-hint" style={{ marginTop: 4 }}>
              以第一张图片高斯模糊作为柔光背景，搭配边距与圆角质感最佳
            </div>
          </div>
        )}

        <div style={{ marginTop: 12 }}>
          <Switch label={t('transparent')} checked={style.transparent} onChange={(v) => setStyle({ transparent: v })} />
        </div>
        {style.transparent && (
          <div className="field-hint" style={{ marginTop: 8 }}>
            {t('transparentHint')}
          </div>
        )}
      </section>

      <div className="divider" />

      <button type="button" className="btn" onClick={() => setStyle(DEFAULT_STYLE)}>
        {t('resetStyle')}
      </button>

      <div className="field-hint">{t('styleHint').replace('{base}', String(BASE_WIDTH))}</div>
    </>
  )
}
