import { Suspense, lazy } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { StudioShell } from './design-system/StudioShell'

const VectorWorkspace = lazy(() => import('./workspaces/vector/VectorWorkspace'))
const ComingSoonWorkspace = lazy(() => import('./workspaces/ComingSoonWorkspace'))

function WorkspaceFallback() {
  return (
    <div
      style={{
        flex: 1,
        display: 'grid',
        placeItems: 'center',
        color: 'var(--sk-text-3)',
        fontSize: 13,
      }}
    >
      正在载入工作台…
    </div>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <StudioShell>
        <Suspense fallback={<WorkspaceFallback />}>
          <Routes>
            <Route path="/" element={<VectorWorkspace />} />
            <Route path="/vector" element={<VectorWorkspace />} />
            <Route
              path="/photo"
              element={
                <ComingSoonWorkspace
                  title="图片工坊"
                  milestone="M2"
                  description="桌面级三栏图像批处理工作台，接入共享自建 R2 IS-Net 抠图与全段无损 DPI 写入"
                  highlights={[
                    '修改尺寸（锁定纵横比与像素预设）与多段无损 DPI 改写',
                    '画布拖拽裁剪、九宫格切图、WASM 压缩 / 指定体积 / GIF 压缩',
                    '批量抠图与纯色/渐变换底直接复用本地 R2 IS-Net 缓存，零重复下载',
                  ]}
                />
              }
            />
            <Route
              path="/eraser"
              element={
                <ComingSoonWorkspace
                  title="框选消除"
                  milestone="M2"
                  description="矩形框选去除水印与杂物，框外像素逐字节无损导出 PNG"
                  highlights={[
                    '默认毫秒级 PatchMatch 零下载快速修复',
                    '可选外挂 LaMa 模型升级为多核 WASM SIMD 加速推理',
                    '与拼图工坊、矢量与图标工作台内存级零拷贝互传',
                  ]}
                />
              }
            />
            <Route
              path="/collage"
              element={
                <ComingSoonWorkspace
                  title="拼图工坊"
                  milestone="M2"
                  description="207 套网格布局、原图比例拼图与长拼图无缝拼接"
                  highlights={[
                    '1~16 张图片网格拼图与交叉渐变长拼图切片',
                    '自由文字、水印模板与共享 IndexedDB 透明贴纸素材库',
                    '支持从矢量与图标 / 框选消除 / 图片工坊一键直发入画',
                  ]}
                />
              }
            />
            <Route
              path="/video/*"
              element={
                <ComingSoonWorkspace
                  title="音视频工坊"
                  milestone="M3"
                  description="52 项本地剪辑转码工具，基于多线程 FFmpeg.wasm 与原生 WebCodecs"
                  highlights={[
                    '格式互转、无损裁剪拼接、音频提取、配乐调色、视频转 GIF 与多帧抽取',
                    '支持搜索/分类/收藏导航与处理中途安全取消',
                    '抽帧与 GIF 产物可一键内存直发至矢量、图标、图片、消除或拼图',
                  ]}
                />
              }
            />
            <Route
              path="/tools/*"
              element={
                <ComingSoonWorkspace
                  title="开发工具"
                  milestone="M3"
                  description="20 款高频编码、格式转换、配色与图表渲染工具，全路由按需懒加载"
                  highlights={[
                    'JSON、进制/Base64/MD5/SHA、URL/JWT/UUID、Crontab、时间戳/GeoHash',
                    'HTML 沙盒、Shiki 代码转图片、配色/取色、二维码与条形码',
                    'Markdown、Mermaid、KaTeX 均按需动态加载，零首屏负担',
                  ]}
                />
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </StudioShell>
    </BrowserRouter>
  )
}
