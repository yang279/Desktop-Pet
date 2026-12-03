import { invoke } from "@tauri-apps/api/core";

export type IdleFrequency = "quiet" | "normal" | "chatty";

export interface AIConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
  systemPrompt: string;
  enabled: boolean;
  idleFrequency: IdleFrequency;
}

export interface ChatMsg {
  role: string;
  content: string;
}

const AI_KEY = "ai_config_v1";
const HISTORY_KEY = "chat_history_v1";

/** 碎碎念间隔(分钟): [下限, 上限] */
export const FREQ_RANGE: Record<IdleFrequency, [number, number]> = {
  quiet: [8, 15],
  normal: [3, 8],
  chatty: [1, 3],
};

export const DEFAULT_AI_CONFIG: AIConfig = {
  baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1",
  apiKey: "",
  model: "qwen-plus",
  systemPrompt:
    "你是一只住在用户桌面上的可爱小宠物。性格活泼、粘人、有点小吃货。用简短、口语化、可爱的语气回复，每句话不超过 60 字，可以适度使用 emoji 和颜文字。",
  enabled: false,
  idleFrequency: "normal",
};

export function loadAIConfig(): AIConfig {
  try {
    const raw = localStorage.getItem(AI_KEY);
    if (raw) return { ...DEFAULT_AI_CONFIG, ...JSON.parse(raw) };
  } catch {
    /* ignore */
  }
  return { ...DEFAULT_AI_CONFIG };
}

export function saveAIConfig(cfg: AIConfig) {
  localStorage.setItem(AI_KEY, JSON.stringify(cfg));
}

/* ---- 轻量记忆: 对话历史持久化 ---- */

const MAX_HISTORY = 20;
const MEMORY_KEY = "memory_v1";
const SUMMARY_THRESHOLD = 20; // 历史达到该条数触发摘要压缩

export function loadChatHistory(): ChatMsg[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (raw) {
      const h = JSON.parse(raw) as ChatMsg[];
      if (Array.isArray(h)) return h.slice(-MAX_HISTORY);
    }
  } catch {
    /* ignore */
  }
  return [];
}

export function saveChatHistory(history: ChatMsg[]) {
  localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(-MAX_HISTORY)));
}

/* ---- 长期记忆: LLM 自动摘要 ---- */

export function loadMemory(): string {
  return localStorage.getItem(MEMORY_KEY) || "";
}

export function saveMemory(m: string) {
  localStorage.setItem(MEMORY_KEY, m);
}

export function clearMemory() {
  localStorage.removeItem(MEMORY_KEY);
  localStorage.removeItem(HISTORY_KEY);
}

export { SUMMARY_THRESHOLD };

/** 把旧对话历史压缩成第三人称记忆摘要(保留用户喜好/重要事实/共同经历) */
export async function summarizeHistory(
  cfg: AIConfig,
  history: ChatMsg[]
): Promise<string | null> {
  const transcript = history
    .map((m) => `${m.role === "user" ? "用户" : "宠物"}: ${m.content}`)
    .join("\n");
  const reply = await chatWithAI(cfg, [
    {
      role: "system",
      content:
        "你是一个记忆压缩助手。把对话历史压缩成第三人称持久记忆摘要，200字以内。保留：用户喜好、重要事实、约定、宠物与用户的经历。不要保留闲聊细节。",
    },
    { role: "user", content: `对话历史:\n${transcript}` },
  ]);
  const t = reply.trim();
  return t || null;
}

export function aiReady(cfg: AIConfig): boolean {
  return cfg.enabled && cfg.apiKey.trim().length > 0;
}

export async function chatWithAI(
  cfg: AIConfig,
  messages: ChatMsg[]
): Promise<string> {
  // 网络抖动自动重试一次(800ms 退避)
  try {
    return await invoke<string>("chat", {
      req: { baseUrl: cfg.baseUrl, apiKey: cfg.apiKey, model: cfg.model, messages },
    });
  } catch (first) {
    await new Promise((r) => setTimeout(r, 800));
    try {
      return await invoke<string>("chat", {
        req: { baseUrl: cfg.baseUrl, apiKey: cfg.apiKey, model: cfg.model, messages },
      });
    } catch (second) {
      // 两次都失败: 合并错误抛出(标注重试过)
      throw new Error(`${String(first).slice(0, 80)}（重试仍失败）`);
    }
  }
}

export const IDLE_TOPICS = [
  "跟主人打个招呼，说一句想他了",
  "说说你现在的心情",
  "吐槽一下今天无聊的日常",
  "说一句想吃的东西",
  "说一句关于天气或季节的话",
  "向主人撒个娇",
];
