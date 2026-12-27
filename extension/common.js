"use strict";
/* sunshine起始页扩展共享逻辑：版本检查、状态读写（popup / about / background 共用） */
const REPO_URL = "https://github.com/Yongshun-Wang/toolbox";
const RAW_BASE = "https://raw.githubusercontent.com/Yongshun-Wang/toolbox/main/extension/";
const DOWNLOAD_URL = REPO_URL + "/releases/download/extension-latest/toolbox-extension.zip";
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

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

async function getState() {
  const r = await chrome.storage.local.get("toolboxState");
  if (r.toolboxState?.tools) return r.toolboxState;
  const categories = SEED_DATA.map((s, i) => ({ id: "cat" + i, name: s.cat }));
  const tools = [];
  SEED_DATA.forEach((s, i) => s.items.forEach(([name, desc, url]) =>
    tools.push({ id: uid(), name, desc, url, catId: "cat" + i, icon: "" })));
  const state = { categories, tools, pins: [], theme: "", bg: { kind: "default" } };
  await chrome.storage.local.set({ toolboxState: state });
  return state;
}
async function saveState(state) {
  await chrome.storage.local.set({ toolboxState: state });
}
