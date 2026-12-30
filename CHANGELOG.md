# 更新日志

版本号严格遵循两段式逢 10 进 1 规范（`v1.0` → `v1.1` → … → `v1.9` → `v2.0`）。

## v1.0

- **全新统一架构 `Ri1035-Studio` 首发底座**：
  - 采用 Sketch 风格统一设计系统（亮/暗双色主题、三栏一屏工作室布局、通用画布与属性检查器组件）；
  - 复用原 `logo.svg` 并生成全套多尺寸站点图标（`favicon.svg`、`favicon.ico`、`apple-touch-icon.png` 及多分辨率 PNG）；
  - 建立彻底解耦的纯算力内核层与全站统一按需外挂 AI 模型中心（共享 `ORT 1.22` WebGPU 优先 / WASM SIMD 回退与 Cloudflare R2 缓存管理，首屏 0 字节 AI 模型流量）；
  - 开屏主页 100% 原版无缺损迁入「矢量与图标」五大工作台：位图→矢量（精绘亚像素引擎 + VTracer / Potrace / ImageTracer、6 套场景模板、AI 2× 超分、4 模式检视、可视化色板改色）、矢量→位图（resvg）、去背景（纯色保护 + R2 IS-Net AI 抠图）、优化压缩（SVGO v4 + 几何后处理）、图标生成（1:1 全平台 SVG / PNG / ICO / ICNS / 全套 ZIP 与批量队列）。
