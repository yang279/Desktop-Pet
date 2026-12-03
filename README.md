# Desktop-Pet 🐷

一只住在桌面上的 Tauri 桌面宠物：写实风格迷你茶杯猪，素材由即梦（Seedance）AI 视频生成 + 自动抠像管线产出。会散步、要吃饭、有亲密度，还能接入大模型陪你聊天。

## ✨ 已实现

| 模块 | 说明 |
|---|---|
| 🪟 桌面悬浮 | 透明无边框置顶小窗（240×240），不进 Dock / 任务栏，启动默认落在主屏右下角 |
| 🐾 宠物 | 写实茶杯猪（AI 生成素材：呼吸 / 左右走路 / 随机小动作槽位），三档大小，自定义命名（头顶名牌显示） |
| 🚶 自动散步 | 满屏随机漫游、屏幕边缘反弹，偶尔停下来发呆；可在设置中关闭 |
| 🍽️ 养成玩法 | 喂食 4 种食物、饱食度（**离线也会饿**）、亲密度等级（喂食/戳一戳提升） |
| ✋ 交互手感 | 点击 Q 弹抖动、抓起来悬空晃动、松手落地弹跳、拖拽任意摆放 |
| 🤖 AI 对话 | 任意 **OpenAI 兼容 API**，支持上下文聊天、周期性碎碎念、头顶气泡回复 |
| 📋 原生菜单 | 宠物右键菜单 + 系统托盘菜单（原生渲染，不受小窗裁剪） |
| ⚙️ 设置窗口 | 独立设置窗口（点击宠物头顶名牌打开）：换宠物 / 大小 / 命名 / 散步 / AI 配置 |

## 🚀 快速开始

环境要求：Node.js 18+、Rust（rustup）、Tauri 2 系统依赖（见 [Tauri 前置](https://tauri.app/start/prerequisites/)）。

```bash
npm install
npm run tauri dev
```

## 🤖 AI 配置

1. 点击宠物头顶名牌，打开设置窗口
2. 在「AI 对话」一节填入你的 API 并启用、保存
3. 右键宠物或托盘菜单点「💬 聊天」，输入后回车，回复显示在宠物头顶气泡

支持任意 OpenAI 兼容接口，常见组合：

| 服务商 | Base URL | 模型示例 |
|---|---|---|
| 通义千问 | `https://dashscope.aliyuncs.com/compatible-mode/v1` | `qwen-plus` |
| DeepSeek | `https://api.deepseek.com` | `deepseek-chat` |
| 火山方舟 | `https://ark.cn-beijing.volces.com/api/v3` | 接入点 ID（`ep-…`） |
| OpenAI | `https://api.openai.com/v1` | `gpt-4o-mini` |
| 月之暗面 | `https://api.moonshot.cn/v1` | `moonshot-v1-8k` |

> API Key 只保存在本机（应用数据目录的 localStorage），请求直接发往你填写的服务商，不经过任何第三方。

## 📦 打包

**本地打包**（当前平台）：

```bash
npm run tauri build
```

**自动打包（CI）**：仓库已配置 GitHub Actions（`.github/workflows/release.yml`），两种触发方式任选：

- 打标签推送：`git tag v0.1.0 && git push --tags`
- 或在仓库 **Actions → Release → Run workflow** 手动触发

构建完成后在 **Releases** 页下载产物：

- Windows：`*-setup.exe`（NSIS 安装包）或 `*.msi`（MSI 安装包）
- Windows 便携版（免安装单文件）：构建后在 **Actions → 该次运行 → Artifacts** 下载 `DesktopPet-portable-windows-x64`，解压即用（需系统自带 WebView2，Win10/11 一般已有）
- macOS：`*.dmg`

发布为草稿状态，需在 Release 页手动点发布。

> 产物未做代码签名：Windows 首次运行可能触发 SmartScreen 提示（点「仍要运行」）；macOS 首次打开需右键 →「打开」。

## 🗺️ Roadmap（还差什么）

- [ ] 物理手感增强：拖拽甩抛惯性、双击弹弓、Q 弹挤压细节
- [ ] 💤 睡觉 / 唤醒（右键睡觉，点一下叫醒）
- [ ] ✅ 待办事项（一句话添加，宠物到期提醒）
- [ ] 🌤️ 天气查询（Open-Meteo，免 key，按 IP 定位）
- [ ] 🔔 系统通知（待办到期 / 饿极了弹通知）
- [ ] 🗣️ TTS 语音朗读（edge-tts）
- [ ] 🔊 点击 / 喂食音效
- [ ] 🐾 多开：同屏养多只，各自独立状态

## ⚠️ 已知局限

- 宠物形象为**静态 PNG 图片**，没有逐帧动画（走路摆腿、跳舞等动作类动画做不了）；所有动效均为 CSS 位移 / 缩放 / 旋转
- 名字、饱食度、亲密度、AI 配置存在 localStorage；更换应用 `identifier` 后数据会重置一次
- 单只宠物单窗口，暂不支持同屏多开

## 🛠️ 技术栈

- [Tauri 2](https://tauri.app)（Rust 后端：托盘 / 原生菜单 / AI 代理请求）
- TypeScript + Vite（前端：宠物渲染 / 养成状态 / 聊天）
- reqwest（rustls，任意 OpenAI 兼容 API 直连）

## 📂 项目结构

```
├── index.html / settings.html    # 主窗口（宠物）/ 设置窗口（多页入口）
├── src/
│   ├── main.ts                   # 宠物窗口逻辑（交互/散步/聊天/气泡）
│   ├── settings.ts               # 设置窗口逻辑
│   ├── ai.ts                     # AI 配置与请求封装
│   ├── state.ts                  # 饱食度 / 亲密度（离线衰减）
│   ├── pets.ts / foods.ts        # 宠物与食物定义
│   └── assets/pets/              # 宠物透明素材图
└── src-tauri/                    # Rust 侧（窗口/托盘/菜单/chat command）
```
