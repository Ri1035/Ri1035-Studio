import { useState } from 'react'
import { Images, Sparkles, Trash2, Upload, X } from 'lucide-react'
import { useI18n } from '../i18n'
import type { CollageStore } from '../hooks/useCollage'

interface Props {
  store: CollageStore
  onPickFiles: () => void
  onFilesDropped?: (files: FileList | File[]) => void
}

export function PhotoTray({ store, onPickFiles }: Props) {
  const { t } = useI18n()
  const { photos, slots, removePhoto, reorderPhotos, unusedCount, emptyCount, clearAll, setCount, origGrid } = store
  const [dragIndex, setDragIndex] = useState<number | null>(null)
  const [overIndex, setOverIndex] = useState<number | null>(null)

  const targetCount = Math.min(16, Math.max(1, photos.length))
  const canFitCount = !origGrid.enabled && photos.length > 0 && targetCount !== slots.length

  return (
    <div className="tray">
      <div className="tray-side">
        <button
          type="button"
          className="btn"
          onClick={onPickFiles}
          aria-label={photos.length > 0 ? t('addMore') : t('addPhotos')}
        >
          <Upload size={14} />
          {photos.length > 0 ? t('addMore') : t('addPhotos')}
        </button>
        <div style={{ display: 'flex', gap: 6 }}>
          <button
            type="button"
            className={`btn${canFitCount ? ' is-fit-highlight' : ' btn-icon'}`}
            style={canFitCount ? { height: 30, padding: '0 8px', fontSize: 11.5 } : undefined}
            title={t('fillFromTray')}
            disabled={photos.length === 0 || origGrid.enabled}
            onClick={() => setCount(targetCount)}
          >
            <Sparkles size={13} />
            {canFitCount && <span>{t('fitToCount', targetCount)}</span>}
          </button>
          <button
            type="button"
            className="btn btn-icon btn-danger"
            title={t('clearAll')}
            disabled={photos.length === 0}
            onClick={() => {
              if (window.confirm('确定清空托盘中的全部图片吗？')) clearAll()
            }}
          >
            <Trash2 size={15} />
          </button>
        </div>
      </div>

      {photos.length === 0 ? (
        <div className="tray-empty">{t('dragHint')}</div>
      ) : (
        <div className="tray-list">
          {photos.map((photo, index) => {
            const unused = index >= slots.length
            return (
              <div
                key={photo.id}
                className={[
                  'tray-item',
                  unused ? 'is-unused' : '',
                  dragIndex === index ? 'is-dragging' : '',
                  overIndex === index ? 'is-drop-target' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                draggable
                title={`${photo.name} · ${photo.width}×${photo.height}（拖拽调整顺序）`}
                onDragStart={(e) => {
                  setDragIndex(index)
                  e.dataTransfer.effectAllowed = 'move'
                  try {
                    e.dataTransfer.setData('text/plain', String(index))
                  } catch {
                    /* 部分浏览器限制 setData，忽略即可 */
                  }
                }}
                onDragEnter={() => setOverIndex(index)}
                onDragOver={(e) => {
                  e.preventDefault()
                  e.dataTransfer.dropEffect = 'move'
                }}
                onDrop={(e) => {
                  e.preventDefault()
                  if (dragIndex != null && dragIndex !== index) reorderPhotos(dragIndex, index)
                  setDragIndex(null)
                  setOverIndex(null)
                }}
                onDragEnd={() => {
                  setDragIndex(null)
                  setOverIndex(null)
                }}
              >
                {photo.thumb ? <img src={photo.thumb} alt={photo.name} /> : null}
                <span className="tray-index">{index + 1}</span>
                <button
                  type="button"
                  className="tray-remove"
                  title={t('remove')}
                  aria-label={t('remove')}
                  onClick={(e) => {
                    e.stopPropagation()
                    removePhoto(photo.id)
                  }}
                >
                  <X size={12} />
                </button>
              </div>
            )
          })}
        </div>
      )}

      <div className="tray-side" style={{ alignItems: 'flex-end', textAlign: 'right' }}>
        <div className="field-value" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <Images size={14} />
          {`${slots.filter(Boolean).length} / ${slots.length}`}
        </div>
        {unusedCount > 0 ? (
          <div className="field-hint">{t('unusedPhotos', unusedCount)}</div>
        ) : emptyCount > 0 ? (
          <div className="field-hint">{t('notEnoughPhotos', emptyCount)}</div>
        ) : (
          <div className="field-hint">{t('allFilled')}</div>
        )}
      </div>
    </div>
  )
}
