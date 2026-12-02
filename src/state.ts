import { foods, type Food } from "./foods";

export interface PetState {
  hunger: number;
  affection: number;
  lastSeen: number;
  lastInteraction: number;
}

const STORAGE_KEY = "pet_states_v1";

const HUNGER_PER_MIN = 0.5;
const AFFECTION_DECAY_MS = 6 * 60 * 60 * 1000; // 每 6 小时不互动 -1
const MAX = 100;

const DEFAULT_STATE: PetState = {
  hunger: 80,
  affection: 0,
  lastSeen: Date.now(),
  lastInteraction: Date.now(),
};

function loadAll(): Record<string, PetState> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw) as Record<string, PetState>;
  } catch {
    /* ignore */
  }
  return {};
}

function saveAll(states: Record<string, PetState>) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(states));
}

function applyDecay(s: PetState) {
  const now = Date.now();
  s.hunger = Math.max(0, s.hunger - ((now - s.lastSeen) / 60000) * HUNGER_PER_MIN);
  const idle = now - s.lastInteraction;
  const decay = Math.floor(idle / AFFECTION_DECAY_MS);
  s.affection = Math.max(0, s.affection - decay);
  s.lastSeen = now;
  s.lastInteraction = now;
}

export function getState(id: string): PetState {
  const states = loadAll();
  if (!states[id]) {
    states[id] = { ...DEFAULT_STATE };
  }
  applyDecay(states[id]);
  saveAll(states);
  return states[id];
}

export function feedPet(id: string, foodId: string): PetState {
  const states = loadAll();
  if (!states[id]) states[id] = { ...DEFAULT_STATE };
  const s = states[id];
  applyDecay(s);
  const food: Food | undefined = foods.find((f) => f.id === foodId);
  if (food) {
    s.hunger = Math.min(MAX, s.hunger + food.hunger);
    s.affection = Math.min(MAX, s.affection + food.affection);
    s.lastInteraction = Date.now();
  }
  saveAll(states);
  return s;
}

export function pokePet(id: string): PetState {
  const states = loadAll();
  if (!states[id]) states[id] = { ...DEFAULT_STATE };
  const s = states[id];
  applyDecay(s);
  s.affection = Math.min(MAX, s.affection + 1);
  s.lastInteraction = Date.now();
  saveAll(states);
  return s;
}

export function affectionLevel(affection: number): { name: string; hearts: number } {
  if (affection < 20) return { name: "陌生", hearts: 1 };
  if (affection < 40) return { name: "熟悉", hearts: 2 };
  if (affection < 70) return { name: "亲密", hearts: 3 };
  return { name: "挚友", hearts: 4 };
}
