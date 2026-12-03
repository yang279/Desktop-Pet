/** 游戏模式: 逗弄(追鼠标) + 接食物(限时接掉落) */

import { getCurrentWindow, cursorPosition, currentMonitor, LogicalPosition } from "@tauri-apps/api/window";

const appWindow = getCurrentWindow();

export type GameMode = "none" | "chase" | "catch";

interface GameCtx {
  scaleFactor: () => number;
  pokeFx: () => void; // 抓到/接住时的特效回调
  onMove: (vx: number) => void; // 追逐方向(水平速度)回调, 用于切走路动画
  onEnd: (summary: string) => void; // 游戏结束(结算/退出)
}

const FOODS = ["🍎", "🥕", "🍰", "🍖"];
const WIN_W = 240;
const WIN_H = 420;

/* ================= 逗弄: 猪追鼠标 ================= */

class ChaseGame {
  private raf = 0;
  private cursorPoll = 0;
  private mouse = { x: 0, y: 0 };
  private vx = 0;
  private vy = 0;
  private lastCatchAt = 0;
  private catchCount = 0;
  private scaleFactor = 1;

  constructor(private ctx: GameCtx) {}

  start() {
    this.cursorPoll = window.setInterval(async () => {
      try {
        const c = await cursorPosition();
        this.mouse = { x: c.x, y: c.y };
        this.scaleFactor = this.ctx.scaleFactor();
      } catch {
        /* ignore */
      }
    }, 80);
    this.loop();
  }

  stop() {
    cancelAnimationFrame(this.raf);
    this.raf = 0; // 置零防止 loop 继续自旋
    clearInterval(this.cursorPoll);
    this.ctx.onMove(0);
  }

  private loop = () => {
    this.raf = requestAnimationFrame(async () => {
      try {
        const pos = await appWindow.outerPosition();
        // 工作区边界(防窗口追鼠标飞出屏幕)
        const monitor = await currentMonitor();
        if (monitor) this.scaleFactor = monitor.scaleFactor;
        const wa = monitor
          ? {
              left: monitor.workArea.position.x / this.scaleFactor,
              top: monitor.workArea.position.y / this.scaleFactor,
              w: monitor.workArea.size.width / this.scaleFactor,
              h: monitor.workArea.size.height / this.scaleFactor,
            }
          : { left: 0, top: 0, w: 1440, h: 900 };

        // 目标: 鼠标全局位置(逻辑坐标) - 窗口中心偏移, 让猪中心贴鼠标
        const cxLogical = this.mouse.x / this.scaleFactor;
        const cyLogical = this.mouse.y / this.scaleFactor;
        const winXLogical = pos.x / this.scaleFactor;
        const winYLogical = pos.y / this.scaleFactor;
        // 目标点也钳制到工作区内(鼠标贴边时窗口不出屏)
        const targetX = Math.min(
          Math.max(cxLogical - (WIN_W / 2), wa.left),
          wa.left + wa.w - WIN_W
        );
        const targetY = Math.min(
          Math.max(cyLogical - (WIN_H * 0.72), wa.top),
          wa.top + wa.h - WIN_H
        );

        const dx = targetX - winXLogical;
        const dy = targetY - winYLogical;
        const dist = Math.hypot(dx, dy);

        // 缓动追踪: 距离越远越快, 近处减速
        const maxSpeed = 5.5;
        const ease = Math.min(1, dist / 180);
        const speed = maxSpeed * ease;
        if (dist > 6 && Math.abs(dx) > 2) {
          this.vx = (dx / dist) * speed;
          this.vy = (dy / dist) * speed;
          const nx = Math.min(Math.max(winXLogical + this.vx, wa.left), wa.left + wa.w - WIN_W);
          const ny = Math.min(Math.max(winYLogical + this.vy, wa.top), wa.top + wa.h - WIN_H);
          await appWindow.setPosition(
            new LogicalPosition(Math.round(nx), Math.round(ny))
          );
          this.ctx.onMove(this.vx);
        } else {
          this.ctx.onMove(0);
        }

        // 抓到: 距离近 + 冷却
        const catchDist = Math.hypot(
          cxLogical - (winXLogical + WIN_W / 2),
          cyLogical - (winYLogical + WIN_H * 0.72)
        );
        const now = Date.now();
        if (catchDist < 50 && now - this.lastCatchAt > 2000) {
          this.lastCatchAt = now;
          this.catchCount += 1;
          this.ctx.pokeFx();
        }
      } catch {
        /* ignore */
      }
      if (this.raf) this.loop();
    });
  };

  summary() {
    return `逗弄结束～扑到了 ${this.catchCount} 次`;
  }
}

/* ================= 接食物: 30 秒限时 ================= */

interface FallingFood {
  el: HTMLDivElement;
  sx: number; // 屏幕逻辑坐标
  sy: number;
  vy: number;
}

class CatchGame {
  private foods: FallingFood[] = [];
  private raf = 0;
  private spawner = 0;
  private countdown = 0;
  private scaleFactor = 1;
  private winPos = { x: 0, y: 0 };
  private score = 0;

  constructor(private ctx: GameCtx) {}

  async start() {
    const pos = await appWindow.outerPosition();
    this.scaleFactor = this.ctx.scaleFactor();
    this.winPos = { x: pos.x / this.scaleFactor, y: pos.y / this.scaleFactor };

    this.countdown = 30 * 1000;
    this.spawner = window.setInterval(() => this.spawnFood(), 1300);
    this.spawnFood();
    this.loop();
  }

  stop() {
    cancelAnimationFrame(this.raf);
    this.raf = 0; // 置零防止 loop 继续自旋
    clearInterval(this.spawner);
    this.foods.forEach((f) => f.el.remove());
    this.foods = [];
    this.ctx.onMove(0);
  }

  private spawnFood() {
    const el = document.createElement("div");
    el.className = "game-food";
    el.textContent = FOODS[Math.floor(Math.random() * FOODS.length)];
    document.body.appendChild(el);
    // 随机 x: 窗口当前 x + [30, 210]
    const sx = this.winPos.x + 30 + Math.random() * 180;
    const sy = this.winPos.y - 40;
    this.foods.push({ el, sx, sy, vy: 2.2 + Math.random() * 1.8 });
  }

  private loop = () => {
    this.raf = requestAnimationFrame(async () => {
      try {
        const bounds = await currentMonitor();
        if (bounds) this.scaleFactor = bounds.scaleFactor;
        const screenH = bounds ? bounds.size.height / this.scaleFactor : 1000;

        // 关键: 每帧读窗口真实位置(不能靠 onMoved 缓存, 有延迟导致食物跟窗口走)
        const pos = await appWindow.outerPosition();
        this.winPos = {
          x: pos.x / this.scaleFactor,
          y: pos.y / this.scaleFactor,
        };

        for (let i = this.foods.length - 1; i >= 0; i--) {
          const f = this.foods[i];
          f.sy += f.vy;

          // 接住判定: 食物到达猪身高度 + 在猪水平范围内
          const pigCenterX = this.winPos.x + WIN_W / 2;
          const pigTopY = this.winPos.y + WIN_H * 0.55;
          if (f.sy >= pigTopY && Math.abs(f.sx - pigCenterX) < 80) {
            f.el.remove();
            this.foods.splice(i, 1);
            this.score += 1;
            this.ctx.pokeFx();
            continue;
          }

          // 落地消失
          if (f.sy > screenH + 40) {
            f.el.remove();
            this.foods.splice(i, 1);
            continue;
          }

          // 更新 DOM(相对窗口位置)
          f.el.style.left = `${f.sx - this.winPos.x}px`;
          f.el.style.top = `${f.sy - this.winPos.y}px`;
        }

        this.countdown -= 16;
        if (this.countdown <= 0) {
          this.stop();
          this.ctx.onEnd(`⏰ 时间到！接住了 ${this.score} 个食物（饱食度 +${this.score} 亲密度 +${this.score}）`);
          return;
        }
      } catch {
        /* ignore */
      }
      if (this.raf) this.loop();
    });
  };

  summary() {
    return `接食物结束～接住了 ${this.score} 个`;
  }
}

/* ================= 工厂 ================= */

export function createGame(mode: GameMode, ctx: GameCtx) {
  if (mode === "chase") return new ChaseGame(ctx);
  if (mode === "catch") return new CatchGame(ctx);
  return null;
}
