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
let chatHistory: ChatMsg[] = [];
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

type AnimState = "idle" | "walkLeft" | "walkRight" | "eat";
let animState: AnimState = "idle";
let lastWalkDir: "walkLeft" | "walkRight" = "walkRight";

function renderPet() {
  petEl.innerHTML = `<div class="pet-body"><img id="pet-anim" src="${currentPet.anims[animState]}" alt="${currentPet.name}" draggable="false" /></div>`;
}

function setAnim(state: AnimState) {
  if (animState === state) return;
  animState = state;
  const img = petEl.querySelector<HTMLImageElement>("#pet-anim");
  if (img) img.src = currentPet.anims[state];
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
  setAnim("eat");
  window.setTimeout(() => {
    petEl.classList.remove("eating");
    setAnim("idle");
  }, 1200);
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
    if (chatHistory.length > 20) chatHistory = chatHistory.slice(-20);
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
  const delay = (3 + Math.random() * 5) * 60 * 1000;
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

async function walkStep() {
  const bounds = await getBounds();
  if (!bounds) return;
  const pos = await appWindow.outerPosition();
  let x = pos.x / scaleFactor;
  let y = pos.y / scaleFactor;
  const W = 240;
  const H = 240;

  x += velX;
  y += velY;

  if (x <= 0) {
    x = 0;
    velX = Math.abs(velX);
    velY = Math.random() < 0.5 ? -Math.abs(velY) : Math.abs(velY);
  }
  if (y <= 0) {
    y = 0;
    velY = Math.abs(velY);
  }
  if (x + W >= bounds.w) {
    x = bounds.w - W;
    velX = -Math.abs(velX);
  }
  if (y + H >= bounds.h) {
    y = bounds.h - H;
    velY = -Math.abs(velY);
  }

  // 动画状态：按水平移动方向播左右走路；发呆(vel=0)播 idle；纯竖直移动保持最近朝向
  if (velX > 0.05) {
    lastWalkDir = "walkRight";
  } else if (velX < -0.05) {
    lastWalkDir = "walkLeft";
  }
  const moving = velX !== 0 || velY !== 0;
  setAnim(moving ? lastWalkDir : "idle");

  await appWindow.setPosition(new LogicalPosition(Math.round(x), Math.round(y)));
}

function randomizeDirection() {
  if (Math.random() < 0.35) {
    velX = 0;
    velY = 0;
  } else {
    const speed = 0.35 + Math.random() * 0.6;
    const angle = Math.random() * Math.PI * 2;
    velX = Math.cos(angle) * speed;
    velY = Math.sin(angle) * speed;
  }
}

function startWalk() {
  if (walking) return;
  walking = true;
  randomizeDirection();
  walkTimer = window.setInterval(() => {
    if (Math.random() < 0.05) randomizeDirection();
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
