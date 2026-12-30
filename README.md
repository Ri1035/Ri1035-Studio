<div align="center">

<img src="./public/logo.svg" width="84" height="84" alt="Ri1035-Studio Logo" />

# Ri1035-Studio

**纯本地矢量、图标、图像与多媒体统一创作工作台**

**当前版本 `v1.0`** · **纯浏览器离线运算 · 零上传**

</div>

---

## 核心特性

- **统一 Sketch 风格工作台**：一套亮/暗双色语义设计令牌、桌面 `100dvh` 三栏一屏工作台（左工具导航 · 中缩放对比画布 · 右属性检查器）。
- **纯算力内核解耦与按需懒加载**：所有矢量引擎、WASM 编解码器与外挂模型均严格按需动态加载，首屏 0 字节冗余模型流量。
- **全站统一按需外挂模型中心**：共享 `ONNX Runtime 1.22`（WebGPU 优先 / WASM SIMD 回退）与自建 Cloudflare R2 缓存，随时查看缓存体积与一键清理。
- **矢量与图标（开屏主页，原版无缺损）**：自研亚像素共享边界精绘引擎（支持线性/径向渐变、可视化色板改色、800% 线框锚点检视）、1:1 全平台图标套件（SVG / PNG / ICO / ICNS / 全套 ZIP 与批量队列）、纯色保护与 IS-Net 复杂去背景、resvg 矢量转位图、SVGO v4 无损优化。

## 本地开发与验证

```bash
# 安装依赖
npm install

# 启动本地开发服务（含 COOP / COEP 隔离头）
npm run dev

# 静态检查
npm run lint

# 运行单元测试与规范守卫
npm test

# 运行矢量内核精度回归验证
npm run test:vector

# 构建生产包至 dist/
npm run build
```
