import { invoke } from "@tauri-apps/api/core";

export interface AIConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
  systemPrompt: string;
  enabled: boolean;
}

export interface ChatMsg {
  role: string;
  content: string;
}

const AI_KEY = "ai_config_v1";

export const DEFAULT_AI_CONFIG: AIConfig = {
  baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1",
  apiKey: "",
  model: "qwen-plus",
  systemPrompt:
    "你是一只住在用户桌面上的可爱小宠物。性格活泼、粘人、有点小吃货。用简短、口语化、可爱的语气回复，每句话不超过 60 字，可以适度使用 emoji 和颜文字。",
  enabled: false,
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

export function aiReady(cfg: AIConfig): boolean {
  return cfg.enabled && cfg.apiKey.trim().length > 0;
}

export async function chatWithAI(
  cfg: AIConfig,
  messages: ChatMsg[]
): Promise<string> {
  return invoke<string>("chat", {
    req: {
      baseUrl: cfg.baseUrl,
      apiKey: cfg.apiKey,
      model: cfg.model,
      messages,
    },
  });
}

export const IDLE_TOPICS = [
  "跟主人打个招呼，说一句想他了",
  "说说你现在的心情",
  "吐槽一下今天无聊的日常",
  "说一句想吃的东西",
  "说一句关于天气或季节的话",
  "向主人撒个娇",
];
