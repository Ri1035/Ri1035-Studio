import { useRef, useState } from 'react'
import { ArrowDown, ArrowUp, GripVertical, ImagePlus, Trash2 } from 'lucide-react'
import { Field, NumberInput, Segmented, Slider, Switch } from './ui/Controls'
import { TextPanel, type TextStore } from './TextPanel'
import { WatermarkPanel } from './WatermarkPanel'
import { AssetPanel } from './AssetPanel'
import { useI18n } from '../i18n'
import type { LongStore } from '../hooks/useLongCollage'
import type { AssetStore } from '../hooks/useAssets'
import {
  LONG_SLICE_HEIGHT,
  LONG_WIDTH_PRESETS,
  layoutLong,
  type LongDirection,
} from '../../../engines/collage/lib/longCollage'
import { BACKGROUND_GRADIENTS } from '../../../engines/collage/lib/render'
import { FORMAT_LABEL } from '../../../engines/collage/lib/export'
import type { ExportFormat } from '../../../engines/collage/types'
import { formatBytes } from '../../../engines/collage/lib/image'

export type LongSubTab = 'images' | 'text' | 'export'

interface Props {
  store: LongStore
  assetStore: AssetStore
  subTab: LongSubTab
  onSubTabChange: (next: LongSubTab) => void
  selectedTextId: string | null
  onSelectText: (id: string | null) => void
  lastResult: { size: number; width: number; height: number; parts?: number } | null
}

const PRESET_BACKGROUNDS = ['#ffffff', '#faf7f2', '#111827', '#0f172a', '#b1e0f6', '#fac1d7', '#d9f99d']

export function LongCollagePanel({
  store,
  assetStore,
  subTab,
  onSubTabChange,
  selectedTextId,
  onSelectText,
  lastResult,
}: Props) {
  const { t } = useI18n()
  const {
    photos,
    style,
    setStyle,
    texts,
    exportState,
    setExportState,
    addFiles,
    removePhoto,
    movePhoto,
    reorderPhoto,
    setNotice,
  } = store
  const fileRef = useRef<HTMLInputElement>(null)
  const [insertAt, setInsertAt] = useState<number | null>(null)
  const [dragIndex, setDragIndex] = useState<number | null>(null)
  const [overIndex, setOverIndex] = useState<number | null>(null)

  const isHorizontal = style.direction === 'horizontal'
  const isWidthPreset = LONG_WIDTH_PRESETS.includes(style.width)
  const selectedText = texts.find((it) => it.id === selectedTextId) ?? null
  const exportLayout = layoutLong(photos, style, exportState.width)

  const handleAddAsset = (file: File) => {
    void addFiles([file], insertAt != null ? insertAt + 1 : undefined)
  }

  const handleFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (!files || files.length === 0) return
    const n = await addFiles(files)
    if (n > 0) setNotice(null)
    e.target.value = ''
  }

  return (
    <>
      <input id="long-file" ref={fileRef} type="file" accept="image/*" multiple hidden onChange={handleFiles} />

      {/* 顶部子分段导航：告别一屏滚到底 */}
      <Segmented<LongSubTab>
        value={subTab}
        onChange={onSubTabChange}
        options={[
          { value: 'images', label: t('longSubImages') },
          { value: 'text', label: t('longSubText') },
          { value: 'export', label: t('longSubExport') },
        ]}
      />

      {subTab === 'images' && (
        <>
          <button type="button" className="btn btn-primary btn-lg" onClick={() => fileRef.current?.click()}>
            <ImagePlus size={16} />
            {t('longUpload')}
          </button>
          <div className="field-hint">{t('longUploadHint')}</div>

          {photos.length > 0 && (
            <section>
              <div className="section-title">
                {t('longStack')} ({photos.length})
              </div>
              <div className="long-stack">
                {photos.map((photo, i) => (
                  <div
                    key={photo.id}
                    draggable
                    className={[
                      'long-stack-item',
                      insertAt === i ? 'is-insert-target' : '',
                      dragIndex === i ? 'is-dragging' : '',
                      overIndex === i && dragIndex !== i ? 'is-drop-over' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    onClick={() => setInsertAt(i === insertAt ? null : i)}
                    onDragStart={(e) => {
                      setDragIndex(i)
                      e.dataTransfer.effectAllowed = 'move'
                      try {
                        e.dataTransfer.setData('text/plain', String(i))
                      } catch {
                        /* ignore */
                      }
                    }}
                    onDragEnter={() => setOverIndex(i)}
                    onDragOver={(e) => {
                      e.preventDefault()
                      e.dataTransfer.dropEffect = 'move'
                    }}
                    onDrop={(e) => {
                      e.preventDefault()
                      if (dragIndex != null && dragIndex !== i) reorderPhoto(dragIndex, i)
                      setDragIndex(null)
                      setOverIndex(null)
                    }}
                    onDragEnd={() => {
                      setDragIndex(null)
                      setOverIndex(null)
                    }}
                    title={t('longInsertPick')}
                  >
                    <span className="long-stack-grip" aria-hidden="true">
                      <GripVertical size={13} />
                    </span>
                    <img className="long-stack-thumb" src={photo.thumb} alt="" />
                    <span className="long-stack-order">{i + 1}</span>
                    <span className="long-stack-name">{photo.name ?? photo.id}</span>
                    <div className="long-stack-actions">
                      <button
                        type="button"
                        title={t('longMoveUp')}
                        disabled={i === 0}
                        onClick={(e) => {
                          e.stopPropagation()
                          movePhoto(i, -1)
                        }}
                      >
                        <ArrowUp size={14} />
                      </button>
                      <button
                        type="button"
                        title={t('longMoveDown')}
                        disabled={i === photos.length - 1}
                        onClick={(e) => {
                          e.stopPropagation()
                          movePhoto(i, 1)
                        }}
                      >
                        <ArrowDown size={14} />
                      </button>
                      <button
                        type="button"
                        title={t('longRemove')}
                        onClick={(e) => {
                          e.stopPropagation()
                          removePhoto(photo.id)
                        }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              <div className="field-hint" style={{ marginTop: 6 }}>
                {insertAt != null ? (
                  <>
                    {t('longInsertActive', insertAt + 1)}
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={{ marginLeft: 8, height: 24, padding: '0 6px', fontSize: 11.5 }}
                      onClick={() => setInsertAt(null)}
                    >
                      {t('longInsertCancel')}
                    </button>
                  </>
                ) : (
                  t('longDragHint')
                )}
              </div>
              <div className="divider" />
            </section>
          )}

          <section>
            <div className="section-title">{t('longSectionStyle')}</div>

            <Field label={t('longDirection')}>
              <Segmented<LongDirection>
                value={style.direction ?? 'vertical'}
                onChange={(direction) => setStyle({ direction })}
                options={[
                  { value: 'vertical', label: t('longDirVertical') },
                  { value: 'horizontal', label: t('longDirHorizontal') },
                ]}
              />
            </Field>

            <Field label={isHorizontal ? '画布高度' : t('longCanvasWidth')} value={`${style.width}px`}>
              <div className="ratio-row">
                {LONG_WIDTH_PRESETS.map((w) => (
                  <button
                    key={w}
                    type="button"
                    className={`ratio-btn${style.width === w ? ' is-active' : ''}`}
                    onClick={() => setStyle({ width: w })}
                  >
                    {w}
                  </button>
                ))}
                <button
                  type="button"
                  className={`ratio-btn${!isWidthPreset ? ' is-active' : ''}`}
                  onClick={() => setStyle({ width: 1440 })}
                >
                  {t('widthCustom')}
                </button>
              </div>
              <div style={{ marginTop: 8 }}>
                <NumberInput value={style.width} min={320} max={4096} onChange={(width) => setStyle({ width })} />
              </div>
              <div className="field-hint" style={{ marginTop: 6 }}>
                {isHorizontal ? '横向长卷基准高度，所有图片按此高度等比拼接' : t('longWidthHint')}
              </div>
            </Field>

            <Field label={t('gap')} value={`${style.gap ?? 0}px`}>
              <Slider
                value={style.gap ?? 0}
                min={0}
                max={80}
                step={2}
                onChange={(gap) => setStyle({ gap, ...(gap > 0 ? { feather: 0 } : null) })}
              />
            </Field>

            <Field label={t('margin')} value={`${style.margin ?? 0}px`}>
              <Slider value={style.margin ?? 0} min={0} max={100} step={2} onChange={(margin) => setStyle({ margin })} />
            </Field>

            <Field label={t('radius')} value={`${style.radius ?? 0}px`}>
              <Slider value={style.radius ?? 0} min={0} max={80} step={2} onChange={(radius) => setStyle({ radius })} />
            </Field>

            <Field label={t('longFeather')} value={(style.gap ?? 0) > 0 ? '间距开启时停用' : `${style.feather}px`}>
              <Slider
                value={style.feather}
                min={0}
                max={300}
                step={4}
                disabled={(style.gap ?? 0) > 0}
                onChange={(feather) => setStyle({ feather })}
              />
              <div className="field-hint">{t('longFeatherHint')}</div>
            </Field>

            <Field label={t('longTitleText')}>
              <input
                className="text-input"
                value={style.title}
                onChange={(e) => setStyle({ title: e.target.value })}
                placeholder={t('longTitle')}
              />
            </Field>
            {style.title && (
              <>
                <Field label={t('longTitleColor')}>
                  <div className="color-row">
                    <input
                      className="swatch"
                      type="color"
                      value={style.titleColor}
                      onChange={(e) => setStyle({ titleColor: e.target.value })}
                      aria-label={t('longTitleColor')}
                    />
                  </div>
                </Field>
                <Field label={t('longTitleSize')} value={`${style.titleSize}px`}>
                  <Slider value={style.titleSize} min={12} max={160} onChange={(titleSize) => setStyle({ titleSize })} />
                </Field>
              </>
            )}

            <Field label={t('bgModeTitle')}>
              <Segmented<'solid' | 'gradient'>
                value={style.bgType ?? 'solid'}
                onChange={(bgType) => setStyle({ bgType, transparent: false })}
                options={[
                  { value: 'solid', label: t('bgModeSolid') },
                  { value: 'gradient', label: t('bgModeGradient') },
                ]}
              />
            </Field>

            {(style.bgType ?? 'solid') === 'gradient' ? (
              <div className="gradient-grid">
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
            ) : (
              <Field label={t('background')}>
                <div className="color-row">
                  <input
                    className="swatch"
                    type="color"
                    value={style.background}
                    onChange={(e) => setStyle({ background: e.target.value, transparent: false })}
                    aria-label={t('background')}
                  />
                  <div className="preset-colors" style={{ marginTop: 0 }}>
                    {PRESET_BACKGROUNDS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        className={`preset-color${!style.transparent && style.background === c ? ' is-active' : ''}`}
                        style={{ background: c }}
                        onClick={() => setStyle({ background: c, transparent: false })}
                        title={c}
                      />
                    ))}
                  </div>
                </div>
              </Field>
            )}

            <Switch checked={style.transparent} label={t('transparent')} onChange={(transparent) => setStyle({ transparent })} />
            <div className="field-hint">{t('transparentHint')}</div>
          </section>
        </>
      )}

      {subTab === 'text' && (
        <>
          <section>
            <div className="section-title">{t('tabText')}</div>
            <TextPanel store={store as TextStore} selectedTextId={selectedTextId} onSelectText={onSelectText} />
            {selectedText && (
              <>
                <Field label="X" value={`${Math.round(selectedText.x * 100)}%`}>
                  <Slider
                    value={selectedText.x}
                    min={0}
                    max={1}
                    step={0.01}
                    onChange={(x) => store.updateText(selectedText.id, { x })}
                  />
                </Field>
                <Field label="Y" value={`${Math.round(selectedText.y * 100)}%`}>
                  <Slider
                    value={selectedText.y}
                    min={0}
                    max={1}
                    step={0.01}
                    onChange={(y) => store.updateText(selectedText.id, { y })}
                  />
                </Field>
                <div className="field-hint">{t('longTextPositionHint')}</div>
              </>
            )}
          </section>

          <div className="divider" />

          <section>
            <div className="section-title">{t('tabWatermark')}</div>
            <WatermarkPanel store={store} />
          </section>
        </>
      )}

      {subTab === 'export' && (
        <>
          <section>
            <div className="section-title">{t('longSectionExport')}</div>

            <Field label={t('exportFormat')}>
              <Segmented<ExportFormat>
                value={exportState.format}
                onChange={(format) => setExportState({ format })}
                options={[
                  { value: 'png', label: FORMAT_LABEL.png },
                  { value: 'jpeg', label: FORMAT_LABEL.jpeg },
                  { value: 'webp', label: FORMAT_LABEL.webp },
                ]}
              />
            </Field>

            <Field
              label={t('exportQuality')}
              value={exportState.format === 'png' ? t('lossless') : `${Math.round(exportState.quality * 100)}%`}
            >
              <Slider
                value={Math.round(exportState.quality * 100)}
                min={50}
                max={100}
                disabled={exportState.format === 'png'}
                onChange={(v) => setExportState({ quality: v / 100 })}
              />
            </Field>

            <Field label={isHorizontal ? '导出高度' : t('longExportWidth')} value={`${exportState.width}px`}>
              <div className="ratio-row">
                {LONG_WIDTH_PRESETS.map((w) => (
                  <button
                    key={w}
                    type="button"
                    className={`ratio-btn${exportState.width === w ? ' is-active' : ''}`}
                    onClick={() => setExportState({ width: w })}
                  >
                    {w}
                  </button>
                ))}
              </div>
              <div style={{ marginTop: 8 }}>
                <NumberInput value={exportState.width} min={320} max={4096} onChange={(width) => setExportState({ width })} />
              </div>
            </Field>

            <Switch checked={exportState.slice} label={t('longSlice')} onChange={(slice) => setExportState({ slice })} />
            <div className="field-hint">{t('longSliceHint')}</div>
            {exportState.slice && (
              <>
                <Field label={isHorizontal ? '每段宽度' : t('longSegment')} value={`${exportState.segment}px`}>
                  <Slider
                    value={exportState.segment ?? LONG_SLICE_HEIGHT}
                    min={1000}
                    max={10000}
                    step={500}
                    onChange={(segment) => setExportState({ segment })}
                  />
                </Field>
                <Switch
                  checked={exportState.zipSlices}
                  label={t('longZipSlices')}
                  onChange={(zipSlices) => setExportState({ zipSlices })}
                />
              </>
            )}

            <Field
              label={t('outputSize')}
              value={`${exportLayout.width} × ${exportLayout.height} px`}
            >
              <div className="field-hint">
                {lastResult
                  ? `${t('lastExport')}：${formatBytes(lastResult.size)}${lastResult.parts && lastResult.parts > 1 ? `（共 ${lastResult.parts} 段）` : ''}`
                  : t('exportSizeHint')}
              </div>
            </Field>
          </section>

          <div className="divider" />

          <section>
            <div className="section-title">{t('tabAssets')}</div>
            <AssetPanel assetStore={assetStore} onAddFileToCollage={handleAddAsset} />
          </section>
        </>
      )}
    </>
  )
}
