# Desktop-Pet 🐷

一只住在桌面上的 Tauri 桌面宠物：**写实风格迷你茶杯猪**（AI 视频生成素材 + 自动抠像管线）。会散步、要吃饭、有亲密度和记忆，还能接入大模型陪你聊天。

## ✨ 已实现

| 模块 | 说明 |
|---|---|
| 🪟 桌面悬浮 | 透明无边框置顶窗（240×420），不进 Dock，启动落在主屏右下角 |
| 🖱️ 点击穿透 | 形状级穿透：只有猪本体/名牌/输入UI可交互，空白区域鼠标直达桌面（300ms 迟滞防脱手） |
| 🐾 宠物 | 写实茶杯猪，三档大小（名牌/浮层自动跟随），自定义命名（头顶名牌贴头） |
| 🎬 AI 生成素材 | 即梦视频 → 绿幕抠像 → 步态周期对齐 → APNG：待机呼吸 / 左右方向走路 |
| 🚶 自然散步 | 走→停→换向状态机（不瞬时掉头）、方向感知动画、工作区边界（不进菜单栏/Dock） |
| 🎯 甩抛物理 | 拖拽甩出带惯性（重力+摩擦+边缘反弹衰减）、弹跳次数上限、轻碰不位移、飞行途中可抓住 |
| 🎲 随机小动作 | 打哈欠/伸懒腰等动作槽位（设置可开关，素材待生成暂为占位） |
| 🍽️ 养成玩法 | 喂食 4 种食物、饱食度（**离线也会饿**）、亲密度、戳一戳 |
| 🤖 AI 对话 | 任意 OpenAI 兼容 API；**请求自动重试**、错误链完整透出、native-tls（代理/TUN 环境友好） |
| 🔐 提示词安全 | **内置不可覆盖的系统提示词**（防注入），用户设置降级为辅助提示（200 字限长 + 控制字符清洗 + 边界声明） |
| 💬 碎碎念 | 三档频率，带天气与记忆上下文 |
| 🧠 记忆系统 | 对话历史持久化 + LLM 自动摘要长期记忆，设置里一键清除 |
| 🌤️ 天气查询 | 可配置城市（Open-Meteo 编码，支持中文）+ IP 定位**三源回退**（ipapi→ip-api→ipip.net），注入 AI 上下文 |
| 📋 待办事项 | 时间**两级解析**：正则秒解（"30分钟后"）→ AI 语义兜底（"下周三下午"）；提醒梯度 + 气泡/系统通知双通道 |
| 🔔 系统通知 | 待办到期 / 饿极了弹系统通知 |
| 💬 浮层系统 | 气泡/聊天/待办/清单**互斥显示**，统一锚定名牌上方；气泡全量显示 ~200 字 |
| 📋 原生菜单 | 宠物右键 + 系统托盘（原生渲染不受小窗裁剪）；拖拽时自动收起浮层 |
| ⚙️ 设置窗口 | 独立窗口（点名牌打开）：现代化 UI，宠物/散步/小动作/城市/碎碎念/AI 配置集中管理 |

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

> API Key 只保存在本机，请求直发你填写的服务商。内置提示词硬编码不可被用户输入覆盖（防提示词注入），用户可填的只是清洗限长后的「辅助人设」。

## 🎬 素材生成管线（做自己的宠物动画）

用即梦等 AI 视频工具生成绿幕视频，一条命令变成宠物动画素材：

```bash
python3 scripts/process_jimeng.py 视频.mp4 src/assets/pets/pig_ idle=0-10
# 多段拆分: walk_left=0-4 walk_right=5-10 ...
```

- 自动：抽帧 → 连通域绿幕抠像（despill/去水印）→ 步态周期对齐（无缝循环）→ 尺寸归一化（底对齐）
- 提示词集：`docs/prompts-full.md`（23 单动作 + 5 动作包，复制即用）
- 生成手册：`docs/jimeng-video-guide.md`
- 换任意角色：`python3 scripts/gen_prompts.py --role pig-cute`（角色卡参数化）
- 网络诊断：`PROBE=weather cargo run --example probe`（同款代码路径实测 API 连通性）

## 📦 打包

**本地打包**：`npm run tauri build`

**CI 自动打包**（`.github/workflows/release.yml`）：

- 打标签推送：`git tag v0.1.2 && git push --tags`
- 或 Actions → Release → Run workflow 手动触发

产物在 **Releases**（草稿，手动 Publish）：Windows `*-setup.exe` / `.msi`、macOS `.dmg`；便携版 exe 在 Artifacts。

> 未签名产物：Windows 首次运行 SmartScreen 提示点「仍要运行」；macOS 右键 →「打开」。

## 🗺️ Roadmap

- [x] 甩抛惯性物理 / 点击穿透
- [x] 🌤️ 天气查询（城市 + IP 三源回退）
- [x] 🔔 系统通知 / ✅ 待办事项（AI 时间解析）
- [x] 🧠 长期记忆 / 🔐 提示词安全加固
- [ ] 💤 睡觉 / 唤醒（三段式，等即梦素材）
- [ ] 🍽️ 吃东西写实素材 / 🎲 小动作素材（槽位已就绪）
- [ ] 🗣️ TTS 语音 / 🔊 点击音效 / 🐾 多开

## ⚠️ 已知局限

- 单只猪（控制素材成本）；换角色走管线 + 提示词生成器
- 随机小动作/喂食动画为占位（等素材，槽位就绪一行接入）
- 养成数据存 localStorage；更换 `identifier` 会重置一次
- 代理环境下建议给国内 API 域名加直连规则（火山网关/百炼）

## 🛠️ 技术栈

- [Tauri 2](https://tauri.app)（Rust：窗口/托盘/原生菜单/网络代理请求/系统通知）
- TypeScript + Vite（前端：动画状态机/物理/穿透 hit-test/养成/聊天记忆）
- Python 管线（Pillow + numpy + scipy）

## 📂 项目结构

```
├── index.html / settings.html     # 主窗口（宠物）/ 设置窗口（多页入口）
├── src/
│   ├── main.ts                    # 宠物窗口（状态机/物理/穿透/散步/待办/聊天/浮层）
│   ├── settings.ts                # 设置窗口
│   ├── ai.ts                      # AI 配置/请求重试/记忆摘要/时间解析/提示词安全
│   ├── todos.ts                   # 待办（存储/中文时间正则/提醒梯度）
│   ├── state.ts                   # 饱食度/亲密度（离线衰减）
│   ├── pets.ts / foods.ts         # 动画槽位 / 食物
│   └── assets/pets/               # AI 生成动画素材（APNG）
├── scripts/                       # 素材管线 + 提示词生成器（Python）
├── docs/                          # 生成手册 / 完整提示词集
└── src-tauri/                     # Rust（窗口/托盘/菜单/chat·weather 命令/网络探针）
```
