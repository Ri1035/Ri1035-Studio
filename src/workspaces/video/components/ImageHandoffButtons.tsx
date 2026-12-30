import { HandoffMenu } from '../../../design-system/HandoffMenu'

interface Props {
  blob: Blob
  name: string
}

function isTransferableImageName(name: string): boolean {
  return /\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(name)
}

/** 将音视频工坊产出的抽帧图像或动图，通过内存总线零拷贝流转至全站视觉工坊 */
export function ImageHandoffButtons({ blob, name }: Props) {
  if (!isTransferableImageName(name)) return null

  const getFiles = () => {
    const ext = name.split('.').pop()?.toLowerCase()
    const fallbackMime =
      ext === 'gif'
        ? 'image/gif'
        : ext === 'jpg' || ext === 'jpeg'
          ? 'image/jpeg'
          : ext === 'webp'
            ? 'image/webp'
            : 'image/png'
    return [new File([blob], name, { type: blob.type || fallbackMime })]
  }

  return (
    <div className="flex flex-wrap gap-2 justify-center mt-3">
      <HandoffMenu
        kind="raster"
        sourceLabel="音视频工坊"
        buttonLabel="发送到其他工坊"
        size="sm"
        placement="up"
        getFiles={getFiles}
      />
    </div>
  )
}
