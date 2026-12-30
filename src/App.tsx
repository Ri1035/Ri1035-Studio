import { Suspense, lazy } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { StudioShell } from './design-system/StudioShell'
import { WorkspaceBoundary } from './design-system/WorkspaceBoundary'

const VectorWorkspace = lazy(() => import('./workspaces/vector/VectorWorkspace'))
const PhotoWorkspace = lazy(() => import('./workspaces/photo/PhotoWorkspace'))
const EraserWorkspace = lazy(() => import('./workspaces/eraser/EraserWorkspace'))
const CollageWorkspace = lazy(() => import('./workspaces/collage/CollageWorkspace'))
const HomeWorkspace = lazy(() => import('./workspaces/home/HomeWorkspace'))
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
            <Route
              path="/"
              element={
                <WorkspaceBoundary name="矢量与图标">
                  <VectorWorkspace />
                </WorkspaceBoundary>
              }
            />
            <Route
              path="/vector"
              element={
                <WorkspaceBoundary name="矢量与图标">
                  <VectorWorkspace />
                </WorkspaceBoundary>
              }
            />
            <Route
              path="/home"
              element={
                <WorkspaceBoundary name="个人主页">
                  <HomeWorkspace />
                </WorkspaceBoundary>
              }
            />
            <Route
              path="/photo"
              element={
                <WorkspaceBoundary name="图片工坊">
                  <PhotoWorkspace />
                </WorkspaceBoundary>
              }
            />
            <Route
              path="/eraser"
              element={
                <WorkspaceBoundary name="框选消除">
                  <EraserWorkspace />
                </WorkspaceBoundary>
              }
            />
            <Route
              path="/collage"
              element={
                <WorkspaceBoundary name="拼图工坊">
                  <CollageWorkspace />
                </WorkspaceBoundary>
              }
            />
            <Route
              path="/video/*"
              element={
                <WorkspaceBoundary name="音视频工坊">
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
                </WorkspaceBoundary>
              }
            />
            <Route
              path="/tools/*"
              element={
                <WorkspaceBoundary name="开发工具">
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
                </WorkspaceBoundary>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </StudioShell>
    </BrowserRouter>
  )
}
