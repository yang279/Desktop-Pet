/** 待办事项: 存储 / 中文时间解析 / 到期提醒判定 */

export interface Todo {
  id: string;
  text: string;
  due?: number; // 时间戳, 无则纯清单
  done: boolean;
  createdAt: number;
  lastReminded: number;
}

const TODOS_KEY = "todos_v1";

export function loadTodos(): Todo[] {
  try {
    const raw = localStorage.getItem(TODOS_KEY);
    if (raw) {
      const t = JSON.parse(raw) as Todo[];
      if (Array.isArray(t)) return t;
    }
  } catch {
    /* ignore */
  }
  return [];
}

export function saveTodos(todos: Todo[]) {
  localStorage.setItem(TODOS_KEY, JSON.stringify(todos));
}

/** 从文本里解析中文时间后缀: "N分钟后/N小时后/半小时后/明天[HH点]" */
export function parseDueText(raw: string): { body: string; due?: number } {
  const now = Date.now();
  let body = raw.trim();
  let due: number | undefined;

  const min = body.match(/(\d+)\s*(?:个)?(?:分钟|分)后/);
  if (min) {
    due = now + Number(min[1]) * 60_000;
    body = body.replace(min[0], "").trim();
  }
  if (due === undefined) {
    const hr = body.match(/(\d+(?:\.\d+)?)\s*(?:个)?小时后/);
    if (hr) {
      due = now + parseFloat(hr[1]) * 3600_000;
      body = body.replace(hr[0], "").trim();
    }
  }
  if (due === undefined && /半小时后/.test(body)) {
    due = now + 1800_000;
    body = body.replace("半小时后", "").trim();
  }
  if (due === undefined) {
    const tm = body.match(/明天\s*(\d{1,2})\s*[点:：]\s*(\d{2})?/);
    if (tm) {
      const d = new Date(now + 86400_000);
      d.setHours(Number(tm[1]), Number(tm[2] || 0), 0, 0);
      due = d.getTime();
      body = body.replace(tm[0], "").trim();
    }
  }
  if (due === undefined && /明天/.test(body)) {
    due = now + 86400_000;
    body = body.replace("明天", "").trim();
  }

  return { body: body || raw.trim(), due };
}

/** 判断哪些待办该提醒了(临近加密, 过期衰减), 调用方负责更新 lastReminded */
export function todosToRemind(todos: Todo[], now = Date.now()): Todo[] {
  const out: Todo[] = [];
  for (const t of todos) {
    if (t.done || t.due === undefined) continue;
    const delta = t.due - now;
    let interval: number;
    if (delta > 30 * 60_000) continue; // 还早
    if (delta > 0) interval = 5 * 60_000; // 30 分钟内: 每 5 分钟
    else if (now - t.due < 60 * 60_000) interval = 10 * 60_000; // 过期 1 小时内: 每 10 分钟
    else interval = 60 * 60_000; // 过期久了: 每小时

    if (now - t.lastReminded >= interval) out.push(t);
  }
  return out;
}

/** 到期时间的友好文案 */
export function dueLabel(due: number, now = Date.now()): string {
  const delta = due - now;
  if (delta <= 0) {
    const late = Math.floor(-delta / 60_000);
    return late < 60 ? `已过期 ${late} 分钟` : `已过期 ${Math.floor(late / 60)} 小时`;
  }
  const m = Math.floor(delta / 60_000);
  if (m < 60) return `${m} 分钟后到期`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} 小时后到期`;
  return `${Math.floor(h / 24)} 天后到期`;
}
