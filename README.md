# Desktop-Pet 🐷

一只住在桌面上的 Tauri 桌面宠物：**写实风格迷你茶杯猪**（AI 视频生成素材 + 自动抠像管线）。会散步、要吃饭、有亲密度和记忆，还能接入大模型陪你聊天。

## ✨ 已实现

| 模块 | 说明 |
|---|---|
| 🪟 桌面悬浮 | 透明无边框置顶小窗（240×240），不进 Dock / 任务栏，启动默认落在主屏右下角 |
| 🐾 宠物 | 写实茶杯猪，三档大小，自定义命名（头顶名牌显示） |
| 🎬 AI 生成素材 | 即梦（Seedance）视频 → 绿幕抠像 → 周期对齐 → APNG：待机呼吸 / 左右方向走路 |
| 🚶 自然散步 | 走→停→换向状态机（不瞬时掉头）、方向感知动画、工作区边界（不进菜单栏/Dock） |
| 🎯 甩抛物理 | 拖拽甩出带惯性（重力 + 摩擦 + 边缘反弹衰减）、落地弹跳、飞行途中可抓住 |
| 🎲 随机小动作 | 打哈欠/伸懒腰等动作槽位（设置可开关，素材待生成暂为占位） |
| 🍽️ 养成玩法 | 喂食 4 种食物、饱食度（**离线也会饿**）、亲密度、戳一戳互动 |
| ✋ 交互手感 | 点击 Q 弹、抓起悬空晃动、落地弹跳、拖拽摆放 |
| 🤖 AI 对话 | 任意 **OpenAI 兼容 API**，上下文聊天、气泡回复 |
| 💬 碎碎念 | 三档频率（安静/正常/话痨），带天气与记忆上下文 |
| 🧠 记忆系统 | 对话历史持久化 + **LLM 自动摘要长期记忆**（记得你的喜好），设置里可一键清除 |
| 🌤️ 天气查询 | IP 定位 + Open-Meteo（免 key），右键即查，并注入 AI 上下文 |
| 📋 待办事项 | 中文时间解析（"开会 30分钟后"），提醒梯度（临近加密），气泡 + 系统通知双通道 |
| 🔔 系统通知 | 待办到期 / 饿极了弹系统通知 |
| 📋 原生菜单 | 宠物右键菜单 + 系统托盘菜单（原生渲染，不受小窗裁剪） |
| ⚙️ 设置窗口 | 独立设置窗口（点击名牌打开）：大小 / 命名 / 散步 / 小动作 / 碎碎念频率 / AI 配置 |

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
| 火山方舟 | `https://ark.cn-beijing.volces.com/api/v3` | 接入点 ID（`ep-…`）或模型 ID |
| OpenAI | `https://api.openai.com/v1` | `gpt-4o-mini` |
| 月之暗面 | `https://api.moonshot.cn/v1` | `moonshot-v1-8k` |

> API Key 只保存在本机（应用数据目录的 localStorage），请求直接发往你填写的服务商，不经过任何第三方。

## 🎬 素材生成管线（做自己的宠物动画）

用即梦等 AI 视频工具生成绿幕视频，一条命令变成宠物动画素材：

```bash
python3 scripts/process_jimeng.py 视频.mp4 src/assets/pets/pig_ idle=0-10
# 多段拆分: walk_left=0-4 walk_right=5-10 ...
```

- 自动：抽帧 → 连通域绿幕抠像（despill/去水印）→ 步态周期对齐（无缝循环）→ 尺寸归一化
- 提示词集：`docs/prompts-full.md`（23 单动作 + 5 动作包，复制即用）
- 生成手册：`docs/jimeng-video-guide.md`（规则 / 清单 / 交付流程）
- 换任意角色：`python3 scripts/gen_prompts.py --role pig-cute`（角色卡参数化，可自定义新角色）

## 📦 打包

**本地打包**（当前平台）：`npm run tauri build`

**自动打包（CI）**：仓库已配置 GitHub Actions（`.github/workflows/release.yml`），两种触发方式任选：

- 打标签推送：`git tag v0.1.2 && git push --tags`
- 或在仓库 **Actions → Release → Run workflow** 手动触发

产物在 **Releases**（草稿，需手动 Publish）：Windows `*-setup.exe` / `.msi`、macOS `.dmg`；便携版 exe 在 Artifacts。

> 产物未签名：Windows 首次运行可能触发 SmartScreen 提示（点「仍要运行」）；macOS 首次打开需右键 →「打开」。

## 🗺️ Roadmap

- [x] 物理手感：拖拽甩抛惯性、边缘反弹、落地弹跳
- [x] 🌤️ 天气查询（Open-Meteo，免 key）
- [x] 🔔 系统通知（待办 / 饿极了）
- [x] ✅ 待办事项（提醒梯度）
- [x] 🧠 长期记忆（LLM 摘要）
- [ ] 💤 睡觉 / 唤醒（三段式，等即梦素材）
- [ ] 🍽️ 吃东西写实素材（等即梦生成后启用喂食动画）
- [ ] 🎲 随机小动作素材（哈欠/伸懒腰等，占位中）
- [ ] 🗣️ TTS 语音朗读
- [ ] 🔊 点击音效
- [ ] 🐾 多开：同屏养多只

## ⚠️ 已知局限

- 宠物为**单只猪**（控制素材成本）；换角色可用 `scripts/gen_prompts.py` + 管线自行扩展
- 随机小动作目前为**占位素材**（与呼吸相同），待 AI 生成真素材后替换槽位即生效
- 喂食动画已暂时禁用（旧素材与写实形象不符），待新素材
- 名字、养成数据、AI 配置存在 localStorage；更换应用 `identifier` 后数据会重置一次

## 🛠️ 技术栈

- [Tauri 2](https://tauri.app)（Rust 后端：窗口 / 托盘 / 原生菜单 / AI·天气代理请求 / 系统通知）
- TypeScript + Vite（前端：动画状态机 / 物理引擎 / 养成状态 / 聊天记忆）
- Python 素材管线（Pillow + numpy + scipy：抠像 / 循环对齐 / APNG）

## 📂 项目结构

```
├── index.html / settings.html     # 主窗口（宠物）/ 设置窗口（多页入口）
├── src/
│   ├── main.ts                    # 宠物窗口（状态机/物理/散步/待办/聊天/气泡）
│   ├── settings.ts                # 设置窗口
│   ├── ai.ts                      # AI 配置 / 请求 / 记忆摘要
│   ├── todos.ts                   # 待办（存储/中文时间解析/提醒梯度）
│   ├── state.ts                   # 饱食度 / 亲密度（离线衰减）
│   ├── pets.ts / foods.ts         # 宠物动画槽位 / 食物
│   └── assets/pets/               # AI 生成动画素材（APNG）
├── scripts/                       # 素材管线 + 提示词生成器（Python）
├── docs/                          # 生成手册 / 完整提示词集
└── src-tauri/                     # Rust 侧（窗口/托盘/菜单/chat/weather 命令）
```
