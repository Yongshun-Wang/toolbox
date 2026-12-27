"use strict";
/* sunshine起始页扩展共享逻辑：版本检查、状态读写（popup / about / background 共用） */
const REPO_URL = "https://github.com/Yongshun-Wang/toolbox";
const RAW_BASE = "https://raw.githubusercontent.com/Yongshun-Wang/toolbox/main/extension/";
const DOWNLOAD_URL = REPO_URL + "/releases/download/extension-latest/toolbox-extension.zip";
function compareVersions(a, b) {
  const pa = String(a).split(".").map(Number), pb = String(b).split(".").map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
  }
  return 0;
}
function parseChangelog(text) {
  const sections = [];
  let cur = null;
  for (const line of text.split("\n")) {
    const m = line.match(/^##\s*v?([\d.]+)\s*(.*)$/);
    if (m) { cur = { version: m[1], date: m[2].trim(), notes: [] }; sections.push(cur); }
    else if (cur && line.trim().startsWith("-"))
      cur.notes.push(line.trim().replace(/^-\s*/, ""));
  }
  return sections;
}
async function checkUpdate() {
  const current = chrome.runtime.getManifest().version;
  const [manifestRes, changelogRes] = await Promise.all([
    fetch(RAW_BASE + "manifest.json", { cache: "no-store" }),
    fetch(RAW_BASE + "CHANGELOG.md", { cache: "no-store" }).catch(() => null)
  ]);
  if (!manifestRes.ok) throw new Error("无法获取仓库版本");
  const latest = (await manifestRes.json()).version;
  const changelog = changelogRes?.ok ? parseChangelog(await changelogRes.text()) : [];
  return { current, latest, hasUpdate: compareVersions(latest, current) > 0, changelog };
}

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

const storage = {
  async get(key) {
    if (globalThis.chrome?.storage?.local) {
      const r = await chrome.storage.local.get(key);
      return r[key];
    }
    try { return JSON.parse(localStorage.getItem(key)); } catch { return undefined; }
  },
  async set(key, value) {
    if (globalThis.chrome?.storage?.local) return chrome.storage.local.set({ [key]: value });
    localStorage.setItem(key, JSON.stringify(value));
  }
};
function seedState() {
  const categories = SEED_DATA.map((s, i) => ({ id: "cat" + i, name: s.cat }));
  const tools = [];
  SEED_DATA.forEach((s, i) => s.items.forEach(([name, desc, url]) =>
    tools.push({ id: uid(), name, desc, url, catId: "cat" + i, icon: "" })));
  return { categories, tools, pins: [], theme: "", bg: { kind: "default" } };
}
/* ---------- 账户同步：工具/分类/置顶/主题经 chrome.storage.sync
   跟随浏览器账户在设备间同步（背景图与图标文件太大，只存本机） ---------- */
function syncPayload(state) {
  return {
    categories: state.categories,
    tools: state.tools.map(t => ({ ...t,
      icon: t.icon && !t.icon.startsWith("data:") ? t.icon : "" })),
    pins: state.pins, theme: state.theme, updatedAt: state.updatedAt || 0
  };
}
async function pushSync(state) {
  if (!globalThis.chrome?.storage?.sync) return;
  try {
    const text = JSON.stringify(syncPayload(state));
    const chunks = {};
    // Bound serialized UTF-8 bytes, including escaped quotes, without splitting characters.
    let n = 0, part = "", bytes = 0;
    const encoder = new TextEncoder();
    for (const ch of text) {
      const size = encoder.encode(JSON.stringify(ch)).length - 2;
      if (bytes + size > 7900) {
        chunks["sync" + n++] = part;
        part = ""; bytes = 0;
      }
      part += ch;
      bytes += size;
    }
    chunks["sync" + n++] = part;
    chunks.syncMeta = { n, updatedAt: state.updatedAt || 0 };
    await chrome.storage.sync.set(chunks);
  } catch { /* 超限或未登录账户时静默，本机数据不受影响 */ }
}
async function pullSync() {
  if (!globalThis.chrome?.storage?.sync) return null;
  try {
    const meta = (await chrome.storage.sync.get("syncMeta")).syncMeta;
    if (!meta?.n) return null;
    const keys = Array.from({ length: meta.n }, (_, i) => "sync" + i);
    const parts = await chrome.storage.sync.get(keys);
    if (keys.some(k => typeof parts[k] !== "string")) return null;
    const remote = JSON.parse(keys.map(k => parts[k]).join(""));
    return remote.updatedAt === meta.updatedAt ? remote : null;
  } catch { return null; }
}
function mergeRemote(state, remote) {
  if (!Array.isArray(remote?.tools) || !Array.isArray(remote.categories)) return state;
  const icons = new Map(state.tools.filter(t => t.icon).map(t => [t.url, t.icon]));
  return { ...state, categories: remote.categories, pins: remote.pins || [],
    theme: remote.theme || "", updatedAt: remote.updatedAt || 0,
    tools: remote.tools.map(t => ({ ...t, icon: t.icon || icons.get(t.url) || "" })) };
}
async function saveState(state) {
  state.updatedAt = Math.max(Date.now(), (state.updatedAt || 0) + 1);
  await storage.set("toolboxState", state);
  await pushSync(state);
}
async function getState() {
  const local = await storage.get("toolboxState");
  const valid = Array.isArray(local?.tools) && Array.isArray(local.categories);
  const remote = await pullSync();
  if (remote && (!valid || remote.updatedAt > (local.updatedAt || 0))) {
    const next = mergeRemote(valid ? local : seedState(), remote);
    await storage.set("toolboxState", next);
    return next;
  }
  if (valid) return local;
  const initial = seedState();
  await saveState(initial);
  return initial;
}
