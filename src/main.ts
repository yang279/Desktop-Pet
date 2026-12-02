import {
  getCurrentWindow,
  currentMonitor,
  LogicalPosition,
} from "@tauri-apps/api/window";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { pets, type Pet } from "./pets";
import { foods } from "./foods";
import { getState, feedPet, pokePet } from "./state";
import {
  loadAIConfig,
  chatWithAI,
  aiReady,
  IDLE_TOPICS,
  FREQ_RANGE,
  loadChatHistory,
  saveChatHistory,
  type ChatMsg,
} from "./ai";

const appWindow = getCurrentWindow();

const stageEl = document.querySelector<HTMLDivElement>("#stage")!;
const petEl = document.querySelector<HTMLDivElement>("#pet")!;
const hudEl = document.querySelector<HTMLDivElement>("#hud")!;
const speechBubbleEl = document.querySelector<HTMLDivElement>("#speech-bubble")!;
const chatBoxEl = document.querySelector<HTMLDivElement>("#chat-box")!;
const chatInputEl = document.querySelector<HTMLInputElement>("#chat-input")!;
const bubblesEl = document.querySelector<HTMLDivElement>("#bubbles")!;
const nameTagEl = document.querySelector<HTMLDivElement>("#name-tag")!;

const SIZES = [
  { label: "小", value: 0.7 },
  { label: "中", value: 1.0 },
  { label: "大", value: 1.35 },
];

const NAMES_KEY = "pet_names_v1";

let currentPet: Pet = pets[0];
let sizeIdx = 1;
let walking = false;
let walkTimer: number | undefined;
let velX = 0;
let velY = 0;
let scaleFactor = 1;
let downPos: { x: number; y: number } | null = null;
let aiConfig = loadAIConfig();
let chatHistory: ChatMsg[] = loadChatHistory();
let speechTimer: number | undefined;
let idleTimer: number | undefined;
let walkInFlight = false;
let resumeWalkAfterDrag = false;

function loadNames(): Record<string, string> {
  try {
    const raw = localStorage.getItem(NAMES_KEY);
    if (raw) return JSON.parse(raw) as Record<string, string>;
  } catch {
    /* ignore */
  }
  return {};
}

let customNames = loadNames();

function displayName(id: string): string {
  return customNames[id] || pets.find((p) => p.id === id)?.name || "";
}

type AnimState = "idle" | "walkLeft" | "walkRight" | "eat" | string;
let animState: AnimState = "idle";
let lastWalkDir: "walkLeft" | "walkRight" = "walkRight";

/** 随机小动作槽位 */
const EXTRA_KEYS = ["yawn", "stretch", "look", "wag", "charm"];
let extrasEnabled = false;
let extraTimer: number | undefined;
let extraUntil = 0;

function renderPet() {
  petEl.innerHTML = `<div class="pet-body"><img id="pet-anim" src="${currentPet.anims[animState as keyof typeof currentPet.anims]}" alt="${currentPet.name}" draggable="false" /></div>`;
}

function setAnim(state: AnimState) {
  if (animState === state) return;
  const src = (currentPet.anims as unknown as Record<string, string | undefined>)[state];
  if (!src) return;
  animState = state;
  const img = petEl.querySelector<HTMLImageElement>("#pet-anim");
  if (img) img.src = src;
}

function scheduleExtras() {
  if (extraTimer) {
    clearInterval(extraTimer);
    extraTimer = undefined;
  }
  if (!extrasEnabled) return;
  // 每 12 秒一次机会, 30% 概率触发 → 平均约 40 秒一个小动作
  extraTimer = window.setInterval(() => {
    if (Date.now() < extraUntil) return;
    if (animState !== "idle") return;
    if (petEl.classList.contains("grabbed")) return;
    if (Math.random() > 0.3) return;
    const key = EXTRA_KEYS[Math.floor(Math.random() * EXTRA_KEYS.length)];
    setAnim(key);
    extraUntil = Date.now() + 3000; // 动作展示 3 秒
    window.setTimeout(() => {
      if (animState === key) setAnim("idle");
    }, 3000);
  }, 12000);
}

function applySize() {
  const body = petEl.querySelector<HTMLElement>(".pet-body");
  if (body) body.style.transform = `scale(${SIZES[sizeIdx].value})`;
}

function poke() {
  petEl.classList.remove("poked");
  void petEl.offsetWidth;
  petEl.classList.add("poked");
}

function updateHud() {
  const st = getState(currentPet.id);
  nameTagEl.textContent = displayName(currentPet.id);
  petEl.classList.toggle("hungry", st.hunger < 30);
}

function spawnEmoji(emoji: string, cls = "bubble-heart") {
  const el = document.createElement("div");
  el.className = cls;
  el.textContent = emoji;
  el.style.left = `${90 + Math.random() * 60}px`;
  el.style.top = `${60 + Math.random() * 40}px`;
  bubblesEl.appendChild(el);
  window.setTimeout(() => el.remove(), 2000);
}

function spawnHearts(count: number) {
  for (let i = 0; i < count; i++) {
    window.setTimeout(() => spawnEmoji("💗"), i * 120);
  }
}

function feed(foodId: string) {
  const food = foods.find((f) => f.id === foodId);
  if (!food) return;
  feedPet(currentPet.id, foodId);

  const foodEl = document.createElement("div");
  foodEl.className = "bubble-food";
  foodEl.textContent = food.emoji;
  foodEl.style.left = "120px";
  foodEl.style.top = "18px";
  bubblesEl.appendChild(foodEl);
  window.setTimeout(() => foodEl.remove(), 800);

  petEl.classList.add("eating");
  window.setTimeout(() => petEl.classList.remove("eating"), 1000);
  window.setTimeout(() => spawnHearts(Math.min(4, food.affection + 1)), 450);

  updateHud();
}

/* ---- 气泡 ---- */

function showSpeech(text: string, thinking = false) {
  speechBubbleEl.textContent = text;
  speechBubbleEl.classList.toggle("thinking", thinking);
  speechBubbleEl.classList.remove("hidden");
  if (speechTimer) clearTimeout(speechTimer);
  if (!thinking) {
    speechTimer = window.setTimeout(
      () => speechBubbleEl.classList.add("hidden"),
      Math.max(4000, text.length * 300)
    );
  }
}

/* ---- 聊天 ---- */

function buildMessages(history: ChatMsg[]): ChatMsg[] {
  const sys = `${aiConfig.systemPrompt}\n你的名字：${displayName(currentPet.id)}（一只${currentPet.name}）。`;
  return [{ role: "system", content: sys }, ...history];
}

function openChat() {
  chatBoxEl.classList.remove("hidden");
  chatInputEl.value = "";
  chatInputEl.focus();
}

async function sendChat() {
  const text = chatInputEl.value.trim();
  if (!text) return;
  chatInputEl.value = "";
  if (!aiReady(aiConfig)) {
    showSpeech("还没连上 AI 呢～ 点我头顶的状态栏，去设置里填 API 吧！");
    return;
  }
  chatHistory.push({ role: "user", content: text });

  showSpeech("（思考中…）", true);
  try {
    const reply = await chatWithAI(aiConfig, buildMessages(chatHistory));
    chatHistory.push({ role: "assistant", content: reply });
    saveChatHistory(chatHistory);
    showSpeech(reply);
    spawnHearts(1);
  } catch (e) {
    chatHistory.pop();
    showSpeech(`说不了话啦：${String(e).slice(0, 80)}`);
  }
}

/* ---- 碎碎念 ---- */

function scheduleIdle() {
  if (idleTimer) clearTimeout(idleTimer);
  const [lo, hi] = FREQ_RANGE[aiConfig.idleFrequency ?? "normal"];
  const delay = (lo + Math.random() * (hi - lo)) * 60 * 1000;
  idleTimer = window.setTimeout(async () => {
    await doIdle();
    scheduleIdle();
  }, delay);
}

async function doIdle() {
  if (!aiReady(aiConfig)) return;
  const topic = IDLE_TOPICS[Math.floor(Math.random() * IDLE_TOPICS.length)];
  try {
    const reply = await chatWithAI(aiConfig, [
      ...buildMessages([]),
      { role: "user", content: `（请${topic}，只说一句话）` },
    ]);
    showSpeech(reply);
  } catch {
    /* ignore */
  }
}

/* ---- 散步 ---- */

async function getBounds() {
  const monitor = await currentMonitor();
  if (!monitor) return null;
  scaleFactor = monitor.scaleFactor;
  return {
    w: monitor.size.width / scaleFactor,
    h: monitor.size.height / scaleFactor,
  };
}

/* ---- 散步: 走→停→转向→再走 状态机, 移动中只有微幅角度游走, 不瞬时掉头 ---- */

let walkAngle = 0;
let walkSpeed = 0;
let restTicks = 0;

function setVelFromAngle() {
  velX = Math.cos(walkAngle) * walkSpeed;
  velY = Math.sin(walkAngle) * walkSpeed;
}

function newDirection(x: number, y: number, bounds: { w: number; h: number }) {
  // 水平为主的散步: 随机朝左/右 ±50°, 保证明显横向移动
  const base = Math.random() < 0.5 ? 0 : Math.PI;
  walkAngle = base + (Math.random() - 0.5) * (Math.PI * 50) / 180;
  walkSpeed = 0.5 + Math.random() * 0.7;
  // 靠近边缘时方向偏向屏幕中心
  const W = 240, H = 240;
  const nearL = x < 100, nearR = x > bounds.w - W - 100;
  const nearT = y < 100, nearB = y > bounds.h - H - 100;
  if (nearL || nearR || nearT || nearB) {
    const cx = (bounds.w - W) / 2, cy = (bounds.h - H) / 2;
    const toCenter = Math.atan2(cy - y, cx - x);
    walkAngle = walkAngle * 0.5 + toCenter * 0.5;
  }
  setVelFromAngle();
}

async function walkStep() {
  const bounds = await getBounds();
  if (!bounds) return;
  const pos = await appWindow.outerPosition();
  let x = pos.x / scaleFactor;
  let y = pos.y / scaleFactor;
  const W = 240;
  const H = 240;

  if (restTicks > 0) {
    // 停留: 静止播 idle; 最后时刻选好新方向, 下一帧才起步(不闪走路动画)
    restTicks -= 1;
    velX = 0;
    velY = 0;
    if (restTicks === 0) {
      newDirection(x, y, bounds);
    }
    setAnim("idle");
    return;
  }

  // 移动: 微幅角度游走(平滑不掉头)
  walkAngle += (Math.random() - 0.5) * 0.02;
  setVelFromAngle();
  x += velX;
  y += velY;

  let resting = false;
  if (Math.random() < 0.016) {
    // 随机小憩 1~4 秒
    restTicks = 25 + Math.floor(Math.random() * 75);
    resting = true;
  } else if (x <= 4 || y <= 4 || x + W >= bounds.w - 4 || y + H >= bounds.h - 4) {
    // 贴边: 停下, 下次出发会被拉向屏幕中心
    restTicks = 15 + Math.floor(Math.random() * 40);
    resting = true;
    x = Math.min(Math.max(x, 4), bounds.w - W - 4);
    y = Math.min(Math.max(y, 4), bounds.h - H - 4);
  }

  if (resting) {
    velX = 0;
    velY = 0;
    setAnim("idle");
  } else {
    // 只在真实水平移动时播走路动画(避免"有动画没移动")
    if (velX > 0.12) {
      lastWalkDir = "walkRight";
    } else if (velX < -0.12) {
      lastWalkDir = "walkLeft";
    }
    setAnim(Math.abs(velX) > 0.12 ? lastWalkDir : "idle");
  }

  await appWindow.setPosition(new LogicalPosition(Math.round(x), Math.round(y)));
}

function startWalk() {
  if (walking) return;
  walking = true;
  restTicks = 0;
  const base = Math.random() < 0.5 ? 0 : Math.PI;
  walkAngle = base + (Math.random() - 0.5) * (Math.PI * 50) / 180;
  walkSpeed = 0.5 + Math.random() * 0.7;
  setVelFromAngle();
  walkTimer = window.setInterval(() => {
    if (walkInFlight) return;
    walkInFlight = true;
    walkStep().finally(() => {
      walkInFlight = false;
    });
  }, 40);
}

function stopWalk() {
  walking = false;
  if (walkTimer) {
    clearInterval(walkTimer);
    walkTimer = undefined;
  }
}

/* ---- 配置应用 ---- */

function applyConfig() {
  const savedPet = localStorage.getItem("pet");
  const nextPet = pets.find((p) => p.id === savedPet) ?? pets[0];
  const petChanged = nextPet.id !== currentPet.id;
  if (petChanged) {
    currentPet = nextPet;
    localStorage.setItem("pet", currentPet.id);
  }
  renderPet();
  const savedSize = Number(localStorage.getItem("size") ?? "1");
  if (savedSize >= 0 && savedSize < SIZES.length && savedSize !== sizeIdx) {
    sizeIdx = savedSize;
  }
  applySize();

  const walkingPref = localStorage.getItem("walking") !== "off";
  if (walkingPref !== walking) {
    walkingPref ? startWalk() : stopWalk();
  }

  aiConfig = loadAIConfig();
  extrasEnabled = localStorage.getItem("extras") === "on";
  scheduleExtras();
  scheduleIdle();
  updateHud();
}

window.addEventListener("DOMContentLoaded", () => {
  applyConfig();

  listen<string>("menu", async (event) => {
    const id = event.payload;
    if (id.startsWith("feed:")) {
      feed(id.slice(5));
    } else if (id === "chat") {
      await appWindow.show();
      openChat();
    } else if (id === "settings") {
      invoke("open_settings").catch(() => {
        /* ignore */
      });
    } else if (id === "toggle") {
      if (await appWindow.isVisible()) {
        await appWindow.hide();
      } else {
        await appWindow.show();
      }
    } else if (id === "quit") {
      await appWindow.close();
    }
  });

  listen("config-updated", () => {
    customNames = loadNames();
    applyConfig();
  });

  window.setInterval(updateHud, 30000);

  stageEl.addEventListener("mousedown", (e) => {
    if (e.button !== 0) return;
    // 拖拽期间暂停散步：系统拖拽与散步定时器同时改窗口位置会互相打架（抽动）
    resumeWalkAfterDrag = walking;
    if (walking) stopWalk();
    // 抓起后停止走路动画（APNG 会持续循环，必须显式切回 idle）
    setAnim("idle");
    petEl.classList.add("grabbed");
    appWindow.outerPosition().then((p) => {
      downPos = { x: p.x, y: p.y };
    });
    appWindow.startDragging();
  });

  window.addEventListener("mouseup", async () => {
    petEl.classList.remove("grabbed");
    if (downPos) {
      const p = await appWindow.outerPosition();
      if (Math.abs(p.x - downPos.x) > 2 || Math.abs(p.y - downPos.y) > 2) {
        petEl.classList.add("dropped");
        window.setTimeout(() => petEl.classList.remove("dropped"), 500);
      }
      downPos = null;
    }
    // 落地弹跳结束后恢复散步
    if (resumeWalkAfterDrag) {
      resumeWalkAfterDrag = false;
      window.setTimeout(() => {
        if (localStorage.getItem("walking") !== "off") startWalk();
      }, 650);
    }
  });

  stageEl.addEventListener("click", () => {
    poke();
    pokePet(currentPet.id);
    updateHud();
    if (Math.random() < 0.4) spawnHearts(1);
  });

  stageEl.addEventListener("contextmenu", (e) => {
    e.preventDefault();
    invoke("show_pet_menu").catch(() => {
      /* ignore */
    });
  });

  // 点击状态栏 → 打开设置窗口
  hudEl.addEventListener("mousedown", (e) => e.stopPropagation());
  hudEl.addEventListener("click", (e) => {
    e.stopPropagation();
    invoke("open_settings").catch(() => {
      /* ignore */
    });
  });

  // 聊天输入
  chatInputEl.addEventListener("keydown", (e) => {
    if (e.key === "Enter") sendChat();
    else if (e.key === "Escape") chatBoxEl.classList.add("hidden");
  });
  chatInputEl.addEventListener("blur", () => {
    window.setTimeout(() => chatBoxEl.classList.add("hidden"), 2000);
  });
});
