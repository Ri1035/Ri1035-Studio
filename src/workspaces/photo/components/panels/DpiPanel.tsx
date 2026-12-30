import { computePrintDimension } from '../../../../engines/photo/core/cropBoxMath'
import { DpiNumberInput, DpiPresetChips, type PanelProps } from './common'

interface DpiPanelProps extends PanelProps {
  origWidth?: number
  origHeight?: number
  origDpi?: number | null
}

/** 修改 DPI（无损字节补丁，实时换算真实印刷物理尺寸） */
export function DpiPanel({ settings, onChange, origWidth, origHeight, origDpi }: DpiPanelProps) {
  const printInfo =
    origWidth && origHeight ? computePrintDimension(origWidth, origHeight, settings.dpi) : null

  return (
    <div className="panel">
      <div className="field">
        <span className="field-label">DPI 预设</span>
        <DpiPresetChips dpi={settings.dpi} onSelect={(dpi) => onChange({ dpi })} />
      </div>
      <div className="field">
        <span className="field-label">自定义 DPI</span>
        <div className="input-row">
          <DpiNumberInput value={settings.dpi} onChange={(dpi) => onChange({ dpi })} />
          <span className="input-suffix">DPI</span>
        </div>
      </div>

      {origWidth && origHeight && printInfo && (
        <div className="dpi-ruler-card">
          <div className="dpi-ruler-row">
            <span>当前原图 DPI</span>
            <strong>{origDpi ? `${Math.round(origDpi)} DPI` : '未标注'}</strong>
          </div>
          <div className="dpi-ruler-row">
            <span>目标印刷尺寸</span>
            <strong>{printInfo.label}</strong>
          </div>
          {printInfo.paperHint && (
            <div className="dpi-ruler-hint">{printInfo.paperHint}（以 {settings.dpi} DPI 打印）</div>
          )}
        </div>
      )}

      <div className="field">
        <span className="field-note">
          仅支持 JPG / PNG；同步写入 pHYs / JFIF / EXIF / Photoshop APP13 / XMP 元数据，兼容 Windows、Photoshop 与 CorelDRAW，不重压缩、零画质损失。
        </span>
      </div>
    </div>
  )
}
