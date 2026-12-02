import { emit } from "@tauri-apps/api/event";
import { pets } from "./pets";
import { loadAIConfig, saveAIConfig, DEFAULT_AI_CONFIG, type IdleFrequency } from "./ai";

const SIZES = [
  { label: "小", value: 0.7 },
  { label: "中", value: 1.0 },
  { label: "大", value: 1.35 },
];

const FREQS: { v: IdleFrequency; label: string; hint: string }[] = [
  { v: "quiet", label: "安静", hint: "8~15 分钟一句" },
  { v: "normal", label: "正常", hint: "3~8 分钟一句" },
  { v: "chatty", label: "话痨", hint: "1~3 分钟一句" },
];

const NAMES_KEY = "pet_names_v1";

const petPicker = document.querySelector<HTMLDivElement>("#pet-picker")!;
const sizePicker = document.querySelector<HTMLDivElement>("#size-picker")!;
const petNameInput = document.querySelector<HTMLInputElement>("#pet-name")!;
const walkToggle = document.querySelector<HTMLInputElement>("#walk-toggle")!;
const extrasToggle = document.querySelector<HTMLInputElement>("#extras-toggle")!;
const aiToggle = document.querySelector<HTMLInputElement>("#ai-toggle")!;
const idleFreqEl = document.querySelector<HTMLDivElement>("#idle-freq")!;
const aiBaseUrl = document.querySelector<HTMLInputElement>("#ai-baseurl")!;
const aiKey = document.querySelector<HTMLInputElement>("#ai-key")!;
const aiModel = document.querySelector<HTMLInputElement>("#ai-model")!;
const aiPrompt = document.querySelector<HTMLTextAreaElement>("#ai-prompt")!;
const saveBtn = document.querySelector<HTMLButtonElement>("#save-btn")!;
const saveHint = document.querySelector<HTMLSpanElement>("#save-hint")!;

let selectedPet = localStorage.getItem("pet") || pets[0].id;
let selectedSize = Number(localStorage.getItem("size") ?? "1");
let selectedFreq: IdleFrequency = loadAIConfig().idleFrequency ?? "normal";

function renderFreqPicker() {
  idleFreqEl.innerHTML = FREQS.map(
    (f) =>
      `<button type="button" class="seg-btn${f.v === selectedFreq ? " active" : ""}" data-v="${f.v}" title="${f.hint}">${f.label}</button>`
  ).join("");
}

function loadNames(): Record<string, string> {
  try {
    const raw = localStorage.getItem(NAMES_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    /* ignore */
  }
  return {};
}

function renderPetPicker() {
  petPicker.innerHTML = pets
    .map(
      (p) =>
        `<button type="button" class="pet-btn${p.id === selectedPet ? " active" : ""}" data-id="${p.id}">
          <span class="pet-emoji">${p.emoji}</span>
          <span class="pet-label">${p.name}</span>
        </button>`
    )
    .join("");
}

function renderSizePicker() {
  sizePicker.innerHTML = SIZES.map(
    (s, i) =>
      `<button type="button" class="seg-btn${i === selectedSize ? " active" : ""}" data-idx="${i}">${s.label}</button>`
  ).join("");
}

function fill() {
  renderPetPicker();
  renderSizePicker();
  renderFreqPicker();
  const names = loadNames();
  petNameInput.value = names[selectedPet] || "";
  const walking = localStorage.getItem("walking") !== "off";
  walkToggle.checked = walking;
  extrasToggle.checked = localStorage.getItem("extras") === "on";
  const cfg = loadAIConfig();
  aiToggle.checked = cfg.enabled;
  aiBaseUrl.value = cfg.baseUrl || DEFAULT_AI_CONFIG.baseUrl;
  aiKey.value = cfg.apiKey;
  aiModel.value = cfg.model || DEFAULT_AI_CONFIG.model;
  aiPrompt.value = cfg.systemPrompt || DEFAULT_AI_CONFIG.systemPrompt;
}

petPicker.addEventListener("click", (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLElement>(".pet-btn");
  if (!btn) return;
  selectedPet = btn.dataset.id!;
  const names = loadNames();
  petNameInput.value = names[selectedPet] || "";
  renderPetPicker();
});

sizePicker.addEventListener("click", (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLElement>(".seg-btn");
  if (!btn) return;
  selectedSize = Number(btn.dataset.idx);
  renderSizePicker();
});

idleFreqEl.addEventListener("click", (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLElement>(".seg-btn");
  if (!btn) return;
  selectedFreq = btn.dataset.v as IdleFrequency;
  renderFreqPicker();
});

async function save() {
  localStorage.setItem("pet", selectedPet);
  localStorage.setItem("size", String(selectedSize));
  localStorage.setItem("walking", walkToggle.checked ? "on" : "off");
  localStorage.setItem("extras", extrasToggle.checked ? "on" : "off");

  const names = loadNames();
  const v = petNameInput.value.trim();
  if (v) names[selectedPet] = v;
  else delete names[selectedPet];
  localStorage.setItem(NAMES_KEY, JSON.stringify(names));

  const cfg = loadAIConfig();
  cfg.enabled = aiToggle.checked;
  cfg.idleFrequency = selectedFreq;
  cfg.baseUrl = aiBaseUrl.value.trim() || DEFAULT_AI_CONFIG.baseUrl;
  cfg.apiKey = aiKey.value.trim();
  cfg.model = aiModel.value.trim() || DEFAULT_AI_CONFIG.model;
  cfg.systemPrompt = aiPrompt.value.trim() || DEFAULT_AI_CONFIG.systemPrompt;
  saveAIConfig(cfg);

  saveHint.textContent = "已保存 ✓";
  window.setTimeout(() => (saveHint.textContent = ""), 1500);
  await emit("config-updated");
}

saveBtn.addEventListener("click", () => {
  save().catch(() => {
    /* ignore */
  });
});

window.addEventListener("DOMContentLoaded", fill);
