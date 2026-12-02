# Desktop-Pet

一只住在桌面上的 Tauri 桌面宠物：默认小猪，可切换小猫 / 小狗。

## 功能

- 透明无边框悬浮窗，常驻桌面最上层，不进 Dock，默认落在屏幕右下角
- 自动散步：满屏随机漫游、边缘反弹，也会停下来发呆
- 养成玩法：喂食（4 种食物）、饱食度（离线也会饿）、亲密度等级、自定义命名（头顶名牌）
- 交互：点击 Q 弹、抓起来悬空晃动、松手落地弹跳
- AI 对话：支持任意 OpenAI 兼容 API（通义千问 / DeepSeek / 火山方舟 / OpenAI 等），可聊天、碎碎念
- 原生菜单：宠物右键与系统托盘菜单，喂食 / 聊天 / 设置 / 显隐 / 退出
- 独立设置窗口：点击宠物头顶名牌打开，换宠物、大小、命名、AI 配置集中管理

## 运行

```bash
npm install
npm run tauri dev
```

## 打包

```bash
npm run tauri build
```

## 技术栈

- [Tauri 2](https://tauri.app)（Rust）
- TypeScript + Vite
- reqwest（AI API 请求，rustls）
