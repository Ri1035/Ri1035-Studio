<div align="center">

<br />

<img src="./public/logo.svg" width="96" height="96" alt="Ri1035-Studio Logo" />

# Ri1035-Studio

**纯浏览器本地运行的矢量、图标、图像与多媒体统一创作工作台**

[![Version](https://img.shields.io/badge/Version-v1.3-2192EB?style=for-the-badge)](./CHANGELOG.md)
[![Live](https://img.shields.io/badge/Online_Demo-Cloudflare_Pages-2192EB?style=for-the-badge)](https://ri1035-studio.pages.dev)
[![Privacy](https://img.shields.io/badge/100%25_%E6%9C%AC%E5%9C%B0%E9%9B%B6%E4%B8%8A%E4%BC%A0-FF7B95?style=for-the-badge)](#架构与零拷贝流转)
[![Stack](https://img.shields.io/badge/React_19_+_Vite_8_+_WASM-B1E0F6?style=for-the-badge&labelColor=142033&color=2192EB)](#技术栈)
[![Theme](https://img.shields.io/badge/Theme-%23B1E0F6_%7C_%232192EB_%7C_%23FAC1D7_%7C_%23FF7B95-FAC1D7?style=for-the-badge&labelColor=142033)](#设计系统与主题)

<p>
  <strong>开屏即创作 · 单窗口内存零拷贝联动 · 首屏 0 字节 AI 模型负担 · 亮/暗双模式自适应</strong>
</p>

<p>
  <a href="#工坊全景矩阵">工坊矩阵</a> ·
  <a href="#架构与零拷贝流转">架构设计</a> ·
  <a href="#按需外挂模型中心">外挂模型中心</a> ·
  <a href="#本地开发与构建">快速开始</a> ·
  <a href="./CHANGELOG.md">更新日志</a>
</p>

</div>

---

## 为什么做 Ri1035-Studio？

日常视觉与多媒体创作往往要在五六个零散网页或重型软件之间来回导出、上传、等待排队。**Ri1035-Studio** 将矢量精绘、全平台图标套件、无损图像批处理、框选消除、207 套拼图排版以及音视频 / 开发者工具收拢至**同一个单窗口工作台**：

- **零上传真本地**：全部算法基于 WebAssembly SIMD、Canvas 2D、WebCodecs 与 WebGPU 在本机浏览器执行，素材不经过任何远程服务器。
- **单窗口内存零拷贝流转**：在任意工坊点击「发送到」，直接通过内存总线将 `File / Blob` 零拷贝送入下一道工序，无需反复下载再上传。
- **轻装首屏 + 按需加速**：开屏 `/` 直达「矢量与图标」工作台，首屏不拉取任何 AI 权重、LaMa 或重型编解码器；三套可选模型由顶栏「模型中心」统一按需下载与缓存管理。
- **工坊自治隔离**：纯算力内核（`src/engines/*`）与界面层（`src/workspaces/*`）彻底解耦，单测强制校验跨工坊零直连，并配备工坊级错误边界，支持每个模块长期独立精进。

---

## 工坊全景矩阵

| 工坊 | 路由 | 状态 | 核心能力亮点 |
| :--- | :--- | :---: | :--- |
| **矢量与图标**（开屏主页） | `/` | **已就绪** | 亚像素共享边界精绘矢量化（渐变/色板直改/800% 线框锚点）、VTracer / Potrace / ImageTracer、`resvg` 高精度栅格化、纯色连通保护 & IS-Net 复杂去背景、SVGO v4 无损压缩、1:1 全平台图标套件（`SVG / PNG / ICO / ICNS / 13 文件 ZIP / 批量队列`） |
| **图片工坊** | `/photo` | **已就绪** | 12 项批处理：锁定比例缩放、多段无损 DPI 写入（pHYs / JFIF / EXIF / APP13 / XMP）、画布拖拽裁剪、九宫格切图、WASM 压缩 & 二分指定体积、GIF 压缩、JPG/PNG/WebP/AVIF/HEIC 互转、Base64、实时水印与滤镜、共享 R2 IS-Net 批量抠图换底 |
| **框选消除** | `/eraser` | **已就绪** | 矩形框选去水印/文字/杂物，**框外像素逐字节无损导出 PNG**；默认毫秒级 PatchMatch 零下载，按需切换同源 `/ort/` **多核 WASM SIMD LaMa** 精细模型，支持浮动透明贴纸 |
| **拼图工坊** | `/collage` | **已就绪** | 1~16 张图片 **207 套网格布局**、原图比例不裁切拼图、长拼图交叉渐变无缝拼接与分屏切片导出、自由变形文字/水印与跨工坊共享 IndexedDB 贴纸素材库 |
| **个人主页与总览** | `/home` | **已就绪** | 绝不开屏打扰，仅在点击顶栏右侧「主页」按钮时单窗口按需切换，展示工坊能力矩阵、架构亮点与创作者主页 |
| **音视频工坊** | `/video` | **已就绪** | 52 项本地剪辑转码工具（多线程 `FFmpeg.wasm` 自建 R2 加速 + 原生 `WebCodecs`），支持秒搜/收藏/历史/取消，抽帧与 GIF 一键零拷贝直发视觉工坊 |
| **开发工具** | `/tools` | **已就绪** | 20 款高频编码/格式化/配色/代码转图/二维码/Markdown/Mermaid/KaTeX 全路由按需懒加载，适配亮/暗双模式 |

---

## 架构与零拷贝流转

```mermaid
flowchart LR
  subgraph Shell["统一晴蓝樱粉设计系统 · 单窗口六大工坊"]
    V["矢量与图标 /"]
    P["图片工坊 /photo"]
    E["框选消除 /eraser"]
    C["拼图工坊 /collage"]
    M["音视频工坊 /video"]
    T["开发工具 /tools"]
    H["个人主页 /home"]
  end

  BUS(("内存零拷贝总线\ntransferStore + HandoffMenu"))
  IDB[("共享 IndexedDB\n透明贴纸素材库")]
  HUB["统一按需模型中心\nORT WebGPU / 多核 WASM"]

  V <--> BUS
  P <--> BUS
  E <--> BUS
  C <--> BUS
  M -- 抽帧 / GIF --> BUS
  E <--> IDB
  C <--> IDB
  V -.按需调用.-> HUB
  P -.按需调用.-> HUB
  E -.按需调用.-> HUB
```

### 分层与目录约定

```text
Ri1035-Studio/
├── public/
│   ├── logo.svg / favicon.* / icon-*.png     # 全套多分辨率站点与应用图标
│   ├── vendor/                               # resvg / vtracer / potrace / svgo / paper / imagetracer
│   ├── ort/                                  # 同源多核 WASM SIMD ONNX Runtime 资产
│   ├── ffmpeg-core/ & ffmpeg-core-mt/        # 同源单线程 & 多线程 FFmpeg 核心脚本
│   └── _headers                              # COOP: same-origin + COEP: credentialless 隔离响应头
├── src/
│   ├── design-system/                        # 晴蓝樱粉四色语义令牌、StudioShell、WorkspaceBoundary、HandoffMenu、模型中心弹窗
│   ├── engines/                              # 零 DOM 纯算力内核（ai / vector / photo / eraser / collage / video）
│   ├── shared/                               # 内存流转总线、流转注册表、共享 IndexedDB 素材库、主题状态、全局拖放、复制组件
│   ├── workspaces/                           # 路由级 React.lazy 自治工坊（vector / photo / eraser / collage / video / devtools / home）
│   └── test/                                 # 13 套 Vitest 单元测试 + 跨工坊零直连架构门禁 + 版本与零水印守卫
└── scripts/                                  # Favicon 生成脚本 + 5 套矢量/AI 内核精度回归验证套件
```

---

## 按需外挂模型中心

所有外挂模型与大体积 WASM 核心均**默认 0 字节首屏下载**，仅在用户主动启用或于顶栏「模型与外观」预下载时从自建 Cloudflare R2 拉取并持久写入浏览器本地缓存，支持随时查看体积与单项/一键清空：

| 资源名称 | 体积 | 开源协议 | 推理 / 执行后端 | 适用工坊（全站共享缓存） |
| :--- | :---: | :---: | :--- | :--- |
| **AI 2× 高清修复** | `2.3 MB` | CC-BY-4.0 | WebGPU 优先 · WASM SIMD 回退 | 矢量转换 · 1:1 图标生成 |
| **IS-Net 复杂背景抠图** | `42.4 MB` | Apache-2.0 | ONNX Runtime 1.22 · WASM SIMD | 矢量去背景 · 图标生成 · 图片工坊批量抠图 |
| **LaMa 精细消除** | `198 MB` | Apache-2.0 | 同源隔离 Worker · 多核 WASM SIMD | 框选消除（默认 PatchMatch 零下载） |
| **FFmpeg 多线程内核** | `31.2 MB` | LGPL / MIT | 同源隔离 `core-mt` + 自建 R2 第一优先源 | 音视频工坊（52 项本地剪辑与转码工具） |

---

## 设计系统与主题

全站统一基于四色晴蓝樱粉主色板构建亮/暗双模式语义令牌（自动跟随系统，亦可点击顶栏图标在「自动 / 浅色 / 深色」间即时切换）：

| 角色 | 晴空浅蓝 | 清透主蓝 | 樱花柔粉 | 珊瑚亮粉 |
| :--- | :---: | :---: | :---: | :---: |
| 色值 | `#B1E0F6` | `#2192EB` | `#FAC1D7` | `#FF7B95` |
| 用途 | 柔和底光 · 选中轻底 · 暗色高光 | 主按钮 · 选框 · 焦点状态 | 版本微光 · 柔和渐变底 | 品牌渐层 · 点睛徽章 · 活跃句柄 |

---

## 技术栈

- **前端框架**：React 19 · TypeScript · React Router 7 · Zustand · Tailwind CSS v4 · Vite 8
- **矢量内核**：自研亚像素精绘引擎（Web Worker）· `resvg` · `VTracer` · `Potrace` · `SVGO v4` · `Paper.js`
- **图像引擎**：`@jsquash/{avif,jpeg,oxipng,png,resize,webp}` · `gifsicle-wasm-browser` · `heic-to` · `exifr` · `piexifjs` · `JSZip`
- **音视频与开发引擎**：`@ffmpeg/ffmpeg`（多线程 `core-mt`）· `mediabunny`（WebCodecs）· `Shiki`（按需 20 语言）· `Mermaid` · `KaTeX` · `QRCode` · `JsBarcode`
- **本地推理**：`ONNX Runtime Web`（WebGPU / 多核 WASM SIMD）+ 跨源隔离响应头（`COOP` + `COEP: credentialless`）
- **质量保障**：`Oxlint` · `Vitest` · 5 套矢量/AI 感知精度回归脚本

---

## 本地开发与构建

要求 **Node.js ≥ 20**。

```bash
# 1. 克隆仓库并安装依赖
git clone https://github.com/Ri1035/Ri1035-Studio.git
cd Ri1035-Studio
npm install

# 2. 启动本地开发服务（内置 COOP / COEP 隔离头）
npm run dev
```

### 常用验证与构建脚本

| 命令 | 说明 |
| :--- | :--- |
| `npm run lint` | 使用 `oxlint` 执行全仓静态规则扫描 |
| `npm test` | 运行 Vitest 全量单测（含 DPI、压缩、布局、架构零直连与版本号守卫） |
| `npm run test:vector` | 运行 5 套矢量与 AI 内核精度回归校验脚本 |
| `npm run build` | 执行 `tsc -b` 类型检查与 `vite build` 生产构建（输出至 `dist/`） |
| `npm run preview` | 本地预览 `dist/` 生产构建产物 |
| `npm run gen:icons` | 基于 `public/logo.svg` 重新生成全套 Favicon 与多尺寸 PNG 图标 |

---

<div align="center">

Made with focus on local-first speed & privacy by **[Ri1035](https://github.com/Ri1035)** · [在线体验](https://ri1035-studio.pages.dev)

</div>
