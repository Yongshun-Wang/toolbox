"use strict";
/* sunshine起始页 · 浏览器扩展版
   聚焦/工具双模式、自定义背景（本地/在线/动图/视频）、自定义分类、
   工具增删改、拖拽换分类与排序、按链接自动获取名称与图标。 */
const $ = s => document.querySelector(s);
/* 图标加载失败时移除图片（不用内联 onerror，扩展 CSP 会拦截） */
document.addEventListener("error", e => {
  if (e.target?.tagName === "IMG") e.target.remove();
}, true);
const esc = s => String(s ?? "").replace(/[&<>"']/g,
  c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

/* 背景大文件存 IndexedDB */
const idb = {
  db: null,
  open() {
    return new Promise((resolve, reject) => {
      if (this.db) return resolve(this.db);
      const req = indexedDB.open("toolbox", 1);
      req.onupgradeneeded = () => req.result.createObjectStore("kv");
      req.onsuccess = () => { this.db = req.result; resolve(this.db); };
      req.onerror = () => reject(req.error);
    });
  },
  async get(key) {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const req = db.transaction("kv").objectStore("kv").get(key);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  },
  async set(key, value) {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const req = db.transaction("kv", "readwrite").objectStore("kv").put(value, key);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  },
  async del(key) {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const req = db.transaction("kv", "readwrite").objectStore("kv").delete(key);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }
};

/* ---------- 状态 ---------- */
let state = null;
let activeCat = "全部";
let editingToolId = null;
let fetchedIcon = "";

async function save() {
  await saveState(state);
}
if (globalThis.chrome?.storage?.onChanged) {
  chrome.storage.onChanged.addListener(async (changes, area) => {
    if (!state) return;
    if (area === "sync" && changes.syncMeta) {
      const remote = await pullSync();
      if (remote && remote.updatedAt > (state.updatedAt || 0))
        await storage.set("toolboxState", mergeRemote(state, remote));
    }
    const next = changes.toolboxState?.newValue;
    if (area !== "local" || !next || next.updatedAt <= (state.updatedAt || 0)) return;
    const backgroundChanged = JSON.stringify(next.bg) !== JSON.stringify(state.bg);
    state = next;
    applyTheme(state.theme || document.documentElement.dataset.theme);
    if (backgroundChanged) {
      await applyBg();
      if (!$("#settingsOverlay").hidden) previewBg();
    }
    render();
  });
}

/* ---------- 背景 ---------- */
let bgObjectUrl = "";
function mediaKind(typeOrUrl) {
  return /\.(mp4|webm)(\?|#|$)/i.test(typeOrUrl) || typeOrUrl.startsWith("video/")
    ? "video" : "image";
}
function showBg(src, kind) {
  const bg = $("#bg");
  bg.innerHTML = kind === "video"
    ? `<video src="${esc(src)}" autoplay muted loop playsinline></video>`
    : `<img src="${esc(src)}" alt="">`;
}
async function applyBg() {
  const bg = state.bg || { kind: "default" };
  if (bgObjectUrl) { URL.revokeObjectURL(bgObjectUrl); bgObjectUrl = ""; }
  if (bg.kind === "local") {
    const rec = await idb.get("bgBlob").catch(() => null);
    if (rec?.blob) {
      bgObjectUrl = URL.createObjectURL(rec.blob);
      return showBg(bgObjectUrl, mediaKind(rec.type || ""));
    }
  }
  if (bg.kind === "url" && bg.url) return showBg(bg.url, mediaKind(bg.url));
  showBg(DEFAULT_BG, "image");
}

/* ---------- 图标 ---------- */
function iconFor(tool) {
  if (tool.icon) return tool.icon;
  try {
    const host = new URL(tool.url).hostname;
    return SEED_ICONS[host] ||
      "https://www.google.com/s2/favicons?domain=" + host + "&sz=64";
  } catch { return ""; }
}
function iconHtml(tool) {
  const hue = [...tool.name].reduce((a, c) => a + c.charCodeAt(0), 0) % 360;
  return `<span class="iconwrap"><span class="letter" style="background:hsl(${hue} 65% 55%)">${esc(tool.name[0] || "?")}</span>` +
    `<img src="${esc(iconFor(tool))}" alt="" loading="lazy"></span>`;
}

/* ---------- 渲染 ---------- */
function sections() {
  const secs = state.categories.map(c => ({
    id: c.id, name: c.name,
    items: state.tools.filter(t => t.catId === c.id)
  }));
  const pinned = state.tools.filter(t => state.pins.includes(t.id));
  if (pinned.length) secs.unshift({ id: "__pin", name: "📌 已置顶", items: pinned });
  return secs;
}
function cardHtml(t) {
  return `<a class="card" draggable="true" data-tool="${t.id}" href="${esc(t.url)}" rel="noopener">
    ${iconHtml(t)}
    <span><span class="name">${esc(t.name)}</span><div class="desc">${esc(t.desc)}</div></span>
    <button class="pin ${state.pins.includes(t.id) ? "on" : ""}" data-pin="${t.id}" title="置顶">⭐</button>
  </a>`;
}
function renderPinned() {
  const pinned = state.tools.filter(t => state.pins.includes(t.id));
  $("#pinnedStrip").innerHTML = pinned.map(t =>
    `<a class="pin-chip" href="${esc(t.url)}" rel="noopener" title="${esc(t.desc || t.name)}">` +
    `<span class="iconwrap" style="width:22px;height:22px">` +
    `<span class="letter" style="background:hsl(${[...t.name].reduce((a,c)=>a+c.charCodeAt(0),0)%360} 65% 55%)">${esc(t.name[0] || "?")}</span>` +
    `<img src="${esc(iconFor(t))}" alt=""></span>${esc(t.name)}</a>`).join("");
}
function render() {
  renderPinned();
  const kw = $("#q").value.trim().toLowerCase();
  const secs = sections();
  const cats = ["全部", ...secs.map(s => s.name)];
  if (!cats.includes(activeCat)) activeCat = "全部";
  $("#tabs").innerHTML = cats.map(c =>
    `<button class="tab ${c === activeCat ? "active" : ""}" data-cat="${esc(c)}">${esc(c)}</button>`).join("");
  document.querySelectorAll(".tab").forEach(t => {
    t.onclick = () => { activeCat = t.dataset.cat; render(); };
    const sec = secs.find(s => s.name === t.dataset.cat);
    if (sec && sec.id !== "__pin") addDropTarget(t, sec.id, null);
  });

  let visible = 0;
  $("#main").innerHTML = secs
    .filter(s => activeCat === "全部" || s.name === activeCat)
    .map(s => {
      const items = s.items.filter(t => !kw ||
        (t.name + " " + t.desc + " " + t.url).toLowerCase().includes(kw));
      if (!items.length && kw) return "";
      visible += items.length;
      const actions = "";
      return `<section data-section="${s.id}"><h2>${esc(s.name)}<span class="count">${items.length} 个</span>${actions}</h2>
        <div class="grid">${items.map(cardHtml).join("")}</div></section>`;
    }).join("");
  $("#empty").style.display = visible ? "none" : "block";
  bindCards();
  document.querySelectorAll("section[data-section]").forEach(sec => {
    if (sec.dataset.section !== "__pin") addDropTarget(sec, sec.dataset.section, null);
  });
}
function bindCards() {
  document.querySelectorAll(".card").forEach(card => {
    const id = card.dataset.tool;
    card.addEventListener("dragstart", e => {
      e.dataTransfer.setData("text/plain", id);
      e.dataTransfer.effectAllowed = "move";
      card.classList.add("dragging");
    });
    card.addEventListener("dragend", () => card.classList.remove("dragging"));
    const tool = state.tools.find(t => t.id === id);
    if (tool) addDropTarget(card, tool.catId, id);
  });
  document.querySelectorAll("[data-pin]").forEach(b => b.onclick = async e => {
    e.preventDefault(); e.stopPropagation();
    const id = b.dataset.pin;
    state.pins = state.pins.includes(id)
      ? state.pins.filter(x => x !== id) : [...state.pins, id];
    await save(); render();
  });
}
/* 拖拽：拖到分类/标签换分类，拖到卡片上插到其前面（同分类即排序） */
function addDropTarget(el, catId, beforeToolId) {
  el.addEventListener("dragover", e => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    el.classList.add(beforeToolId ? "drop-before" : "drop-ok");
  });
  el.addEventListener("dragleave", () => el.classList.remove("drop-ok", "drop-before"));
  el.addEventListener("drop", async e => {
    e.preventDefault(); e.stopPropagation();
    el.classList.remove("drop-ok", "drop-before");
    const id = e.dataTransfer.getData("text/plain");
    const tool = state.tools.find(t => t.id === id);
    if (!tool || id === beforeToolId) return;
    state.tools = state.tools.filter(t => t.id !== id);
    tool.catId = catId;
    const idx = beforeToolId
      ? state.tools.findIndex(t => t.id === beforeToolId) : -1;
    if (idx >= 0) state.tools.splice(idx, 0, tool);
    else state.tools.push(tool);
    await save(); render();
  });
}

/* ---------- 分类增删改 ---------- */
async function renameCat(id) {
  const cat = state.categories.find(c => c.id === id);
  const name = prompt("分类名称：", cat.name);
  if (!name?.trim()) return;
  if (activeCat === cat.name) activeCat = name.trim();
  cat.name = name.trim();
  await save(); render();
}
async function deleteCat(id) {
  const cat = state.categories.find(c => c.id === id);
  const count = state.tools.filter(t => t.catId === id).length;
  if (!confirm(`删除分类「${cat.name}」？其中 ${count} 个工具将移到其他分类。`)) return;
  state.categories = state.categories.filter(c => c.id !== id);
  if (!state.categories.length)
    state.categories.push({ id: uid(), name: "📦 未分类" });
  const fallback = state.categories[0].id;
  state.tools.forEach(t => { if (t.catId === id) t.catId = fallback; });
  await save(); render();
}

/* ---------- 按链接自动获取名称与图标 ---------- */
function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}
async function fetchIconDataUrl(iconUrl) {
  try {
    const r = await fetch(iconUrl);
    if (!r.ok) return "";
    const blob = await r.blob();
    if (!blob.type.startsWith("image") || blob.size > 300 * 1024) return iconUrl;
    return await blobToDataUrl(blob);
  } catch { return ""; }
}
async function fetchMeta(rawUrl) {
  let url = rawUrl.trim();
  if (!/^https?:\/\//.test(url)) url = "https://" + url;
  const u = new URL(url);
  let name = "", desc = "", icon = "";
  try {
    const r = await fetch(url, { credentials: "omit" });
    const html = await r.text();
    const doc = new DOMParser().parseFromString(html, "text/html");
    name = doc.querySelector('meta[property="og:site_name"]')?.content ||
           doc.title?.split(/[|\-–—·]/)[0].trim() || "";
    desc = doc.querySelector('meta[name="description"]')?.content ||
           doc.querySelector('meta[property="og:description"]')?.content || "";
    const links = [...doc.querySelectorAll('link[rel*="icon"]')].map(l => ({
      href: l.getAttribute("href"),
      score: (l.rel.includes("apple-touch") ? 2 : 1) * 1000 +
             (parseInt(l.getAttribute("sizes")) || 0)
    })).filter(l => l.href).sort((a, b) => b.score - a.score);
    for (const l of links.slice(0, 4)) {
      icon = await fetchIconDataUrl(new URL(l.href, r.url || url).href);
      if (icon) break;
    }
  } catch { /* 站点不可达时走兜底 */ }
  if (!icon) icon = await fetchIconDataUrl(u.origin + "/favicon.ico");
  if (!icon) icon = "https://www.google.com/s2/favicons?domain=" + u.hostname + "&sz=64";
  if (!name) name = u.hostname.replace(/^www\./, "");
  return { url, name: name.slice(0, 60), desc: desc.slice(0, 80), icon };
}

/* ---------- 工具增删改弹窗 ---------- */
function openToolModal(toolId) {
  editingToolId = toolId || null;
  fetchedIcon = "";
  const tool = state.tools.find(t => t.id === toolId);
  $("#toolModalTitle").textContent = tool ? "编辑工具" : "添加工具";
  $("#fUrl").value = tool?.url || "";
  $("#fName").value = tool?.name || "";
  $("#fDesc").value = tool?.desc || "";
  $("#fetchStatus").textContent = "";
  fillCatSelect(tool?.catId);
  updateIconPreview(tool ? iconFor(tool) : "");
  $("#toolOverlay").hidden = false;
  $("#fUrl").focus();
}
function fillCatSelect(selectedId) {
  $("#fCat").innerHTML =
    `<option value="__new">＋ 自定义分类…</option>` +
    state.categories.map(c =>
      `<option value="${c.id}" ${selectedId === c.id ? "selected" : ""}>${esc(c.name)}</option>`).join("");
  if (!selectedId && state.categories[0]) $("#fCat").value = state.categories[0].id;
}
function updateIconPreview(src) {
  $("#fIconPreview").innerHTML = src ? `<img src="${esc(src)}" alt="">` : "（自动获取后显示）";
}
async function autoFetch() {
  const raw = $("#fUrl").value.trim();
  if (!raw) { $("#fetchStatus").textContent = "先填网址。"; return null; }
  $("#fetchStatus").textContent = "正在获取名称与图标…";
  try {
    if (globalThis.chrome?.runtime?.getManifest().optional_host_permissions) {
      const url = new URL(/^https?:\/\//i.test(raw) ? raw : "https://" + raw);
      if (!await chrome.permissions.request({ origins: [url.protocol + "//" + url.hostname + "/*"] })) {
        $("#fetchStatus").textContent = "未授权访问，请手动填写。";
        return null;
      }
    }
    const meta = await fetchMeta(raw);
    $("#fUrl").value = meta.url;
    if (!$("#fName").value.trim()) $("#fName").value = meta.name;
    if (!$("#fDesc").value.trim()) $("#fDesc").value = meta.desc;
    fetchedIcon = meta.icon;
    updateIconPreview(meta.icon);
    $("#fetchStatus").textContent = "已获取：" + meta.name;
    return meta;
  } catch {
    $("#fetchStatus").textContent = "获取失败，请手动填写名称。";
    return null;
  }
}
async function saveTool() {
  let url = $("#fUrl").value.trim();
  if (!url) { $("#fetchStatus").textContent = "网址不能为空。"; return; }
  if (!/^https?:\/\//.test(url)) url = "https://" + url;
  if (!$("#fName").value.trim() && !globalThis.chrome?.runtime?.getManifest().optional_host_permissions)
      await autoFetch();
  const data = {
    name: $("#fName").value.trim() || new URL(url).hostname,
    desc: $("#fDesc").value.trim(),
    url, catId: $("#fCat").value,
    icon: fetchedIcon || undefined
  };
  if (editingToolId) {
    const tool = state.tools.find(t => t.id === editingToolId);
    Object.assign(tool, data, { icon: data.icon ?? tool.icon });
  } else {
    state.tools.push({ id: uid(), ...data, icon: data.icon || "" });
  }
  await save();
  $("#toolOverlay").hidden = true;
  render();
}

/* ---------- 背景与数据弹窗 ---------- */
function previewBg() {
  const media = $("#bg").firstElementChild;
  const thumb = $("#bgThumb");
  thumb.replaceChildren();
  if (media) {
    const copy = media.cloneNode();
    if (copy.tagName === "VIDEO") {
      copy.autoplay = false;
      copy.muted = true;
      copy.preload = "metadata";
    }
    thumb.append(copy);
  }
  $("#bgKind").textContent = ({local: "本地背景", url: "在线背景"})[state.bg?.kind] || "默认背景";
  $("#bgUrl").value = state.bg?.kind === "url" ? state.bg.url : "";
}
async function changeBg(source) {
  const local = source instanceof File;
  const status = $("#bgStatus");
  const buttons = [$("#bgPick"), $("#bgUrlApply"), $("#bgReset")];
  if (buttons.some(b => b.disabled)) return;
  if (!local && !/^https?:\/\//i.test(source)) {
    status.textContent = "请输入以 http:// 或 https:// 开头的链接。";
    return;
  }
  buttons.forEach(b => b.disabled = true);
  status.textContent = "正在加载背景…";
  const src = local ? URL.createObjectURL(source) : source;
  try {
    const video = mediaKind(local ? source.type : src) === "video";
    await new Promise((resolve, reject) => {
      const media = document.createElement(video ? "video" : "img");
      const timer = setTimeout(reject, 15000);
      media[video ? "onloadeddata" : "onload"] = () => { clearTimeout(timer); resolve(); };
      media.onerror = () => { clearTimeout(timer); reject(); };
      media.src = src;
    });
    if (local) await setLocalBg(source);
    else {
      state.bg = { kind: "url", url: src };
      await save(); await applyBg();
      status.textContent = "已应用在线背景。";
    }
    if (!$("#settingsOverlay").hidden) previewBg();
  } catch {
    status.textContent = "无法应用背景，请检查文件格式或链接后重试。";
  } finally {
    if (local) URL.revokeObjectURL(src);
    buttons.forEach(b => b.disabled = false);
  }
}
async function setLocalBg(file) {
  await idb.set("bgBlob", { blob: file, type: file.type });
  state.bg = { kind: "local" };
  await save(); await applyBg();
  $("#bgStatus").textContent = "已应用本地背景：" + file.name;
}
async function exportData() {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "sunshine-config.json";
  a.click();
  URL.revokeObjectURL(a.href);
}
async function importData(file) {
  const data = JSON.parse(await file.text());
  if (!Array.isArray(data.tools) || !Array.isArray(data.categories))
    throw new Error("格式不对");
  const categories = [...state.categories], tools = [...state.tools];
  const ids = new Map();
  const urls = new Set(tools.map(t => {
    try { return new URL(t.url).href; } catch { return t.url; }
  }));
  for (const c of data.categories) {
    if (typeof c?.name !== "string" || !c.name.trim() || !c.id || ids.has(c.id))
      throw new Error("分类无效");
    const name = c.name.trim();
    let local = categories.find(item => item.name === name);
    if (!local) {
      local = { id: uid(), name };
      categories.push(local);
    }
    ids.set(c.id, local.id);
  }
  for (const t of data.tools) {
    const url = new URL(t.url);
    if (!/^https?:$/.test(url.protocol) || !ids.has(t.catId) ||
        typeof t.name !== "string" || !t.name.trim()) throw new Error("工具无效");
    if (urls.has(url.href)) continue;
    urls.add(url.href);
    tools.push({ id: uid(), catId: ids.get(t.catId), url: url.href, name: t.name.trim(),
      desc: typeof t.desc === "string" ? t.desc : "",
      icon: typeof t.icon === "string" && /^(https?:|data:image\/)/i.test(t.icon) ? t.icon : "" });
  }
  const added = tools.length - state.tools.length;
  if (added || categories.length !== state.categories.length) {
    const next = { ...state, categories, tools };
    await saveState(next);
    state = next;
    render();
  }
  $("#bgStatus").textContent = '新增 ' + added + ' 个工具，跳过 ' + (data.tools.length - added) + ' 个重复网址。';
}

/* ---------- 右键菜单：管理单个工具 / 分类 ---------- */
function closeCtxMenu() { $("#ctxMenu").hidden = true; }
function showCtxMenu(x, y, items) {
  const menu = $("#ctxMenu");
  menu.innerHTML = items.map((it, i) =>
    `<button data-ctx="${i}" class="${it.danger ? "danger" : ""}">${esc(it.label)}</button>`).join("");
  menu.hidden = false;
  menu.style.left = Math.min(x, innerWidth - menu.offsetWidth - 12) + "px";
  menu.style.top = Math.min(y, innerHeight - menu.offsetHeight - 12) + "px";
  menu.querySelectorAll("[data-ctx]").forEach(b => b.onclick = () => {
    closeCtxMenu();
    items[Number(b.dataset.ctx)].fn();
  });
}
function toolCtxMenu(e, tool) {
  const pinned = state.pins.includes(tool.id);
  showCtxMenu(e.clientX, e.clientY, [
    { label: "✏️ 编辑工具", fn: () => openToolModal(tool.id) },
    { label: pinned ? "⭐ 取消置顶" : "⭐ 置顶（聚焦模式显示）", fn: async () => {
        state.pins = pinned ? state.pins.filter(x => x !== tool.id)
                            : [...state.pins, tool.id];
        await save(); render();
      } },
    { label: "🗑️ 删除工具", danger: true, fn: async () => {
        if (!confirm(`删除工具「${tool.name}」？`)) return;
        state.tools = state.tools.filter(t => t.id !== tool.id);
        state.pins = state.pins.filter(x => x !== tool.id);
        await save(); render();
      } }
  ]);
}
function catCtxMenu(e, catId) {
  showCtxMenu(e.clientX, e.clientY, [
    { label: "✏️ 分类改名", fn: () => renameCat(catId) },
    { label: "🗑️ 删除分类", danger: true, fn: () => deleteCat(catId) }
  ]);
}

/* ---------- 模式与主题 ---------- */
function setMode(tools) {
  document.body.classList.toggle("mode-tools", tools);
  document.body.classList.toggle("mode-focus", !tools);
  $("#q").focus();
}
function applyTheme(t) {
  document.documentElement.dataset.theme = t;
  $("#themeBtn").textContent = t === "light" ? "🌙 深色" : "☀️ 浅色";
  state.theme = t;
}
function tick() {
  const now = new Date();
  $("#time").textContent = now.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" });
  $("#date").textContent = now.toLocaleDateString("zh-CN",
    { month: "long", day: "numeric", weekday: "long" });
}

/* ---------- 事件绑定 ---------- */
function bind() {
  $("#q").addEventListener("input", render);
  $("#searchForm").addEventListener("submit", e => {
    e.preventDefault();
    const q = $("#q").value.trim();
    if (q) location.assign($("#engine").value + encodeURIComponent(q));
  });
  document.addEventListener("contextmenu", e => {
    if (!$("#toolOverlay").hidden || !$("#settingsOverlay").hidden) return;
    e.preventDefault();
    const card = e.target.closest(".card");
    if (card && document.body.classList.contains("mode-tools")) {
      const tool = state.tools.find(t => t.id === card.dataset.tool);
      if (tool) return toolCtxMenu(e, tool);
    }
    const sec = e.target.closest("section[data-section]");
    const tab = e.target.closest(".tab");
    const catName = sec ? null : tab?.dataset.cat;
    const catId = sec?.dataset.section ||
      state.categories.find(c => c.name === catName)?.id;
    if (catId && catId !== "__pin" &&
        document.body.classList.contains("mode-tools") &&
        (e.target.closest("h2") || tab)) return catCtxMenu(e, catId);
    closeCtxMenu();
    setMode(!document.body.classList.contains("mode-tools"));
  });
  document.addEventListener("click", e => {
    if (!e.target.closest("#ctxMenu")) closeCtxMenu();
  });
  document.addEventListener("dblclick", e => {
    if (e.target.closest("a,button,select,input,.modal")) return;
    setMode(!document.body.classList.contains("mode-tools"));
  });
  document.addEventListener("keydown", e => {
    if (e.key === "Escape") {
      if (!$("#ctxMenu").hidden) return closeCtxMenu();
      if (!$("#toolOverlay").hidden) return $("#toolOverlay").hidden = true;
      if (!$("#settingsOverlay").hidden) return $("#settingsClose").click();
      setMode(false);
    }
    if ($("#settingsOverlay").hidden && e.key === "/" && document.activeElement !== $("#q") &&
        !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) {
      e.preventDefault(); $("#q").focus();
    }
  });
  $("#addToolBtn").onclick = () => openToolModal(null);
  $("#themeBtn").onclick = async () => {
    applyTheme(document.documentElement.dataset.theme === "light" ? "dark" : "light");
    await save();
  };
  $("#fCat").addEventListener("change", async e => {
    if (e.target.value !== "__new") return;
    const name = prompt("新分类名称（可以带 emoji，如 📚 学习）：");
    if (!name?.trim()) { fillCatSelect(state.categories[0]?.id); return; }
    const cat = { id: uid(), name: name.trim() };
    state.categories.push(cat);
    await save();
    fillCatSelect(cat.id);
    render();
  });
  $("#fetchBtn").onclick = autoFetch;
  $("#fUrl").addEventListener("blur", () => {
    if (!globalThis.chrome?.runtime?.getManifest().optional_host_permissions &&
        $("#fUrl").value.trim() && !$("#fName").value.trim()) autoFetch();
  });
  $("#toolSave").onclick = saveTool;
  $("#toolCancel").onclick = () => $("#toolOverlay").hidden = true;
  $("#settingsBtn").onclick = () => {
    $("#bgStatus").textContent = "";
    $("#settingsOverlay").hidden = false;
    previewBg();
    $("#bgPick").focus();
  };
  $("#settingsClose").onclick = () => {
    $("#settingsOverlay").hidden = true;
    $("#bgThumb").replaceChildren();
    $("#settingsBtn").focus();
  };
  $("#bgPick").onclick = () => $("#bgFile").click();
  $("#bgFile").addEventListener("change", e => {
    const file = e.target.files[0];
    e.target.value = "";
    if (file) changeBg(file);
  });
  $("#bgUrlApply").onclick = () => changeBg($("#bgUrl").value.trim());
  $("#bgUrl").onkeydown = e => {
    if (e.key === "Enter" && !e.isComposing) $("#bgUrlApply").click();
  };
  $("#bgReset").onclick = async () => {
    state.bg = { kind: "default" };
    await idb.del("bgBlob").catch(() => {});
    await save(); await applyBg();
    previewBg();
    $("#bgStatus").textContent = "已恢复默认背景。";
  };
  $("#exportBtn").onclick = exportData;
  $("#importBtn").onclick = () => $("#importFile").click();
  $("#importFile").addEventListener("change", async e => {
    if (!e.target.files[0]) return;
    const file = e.target.files[0];
    e.target.value = "";
    try { await importData(file); }
    catch { $("#bgStatus").textContent = "导入失败：文件格式不对。"; }
  });
  for (const id of ["#toolOverlay", "#settingsOverlay"]) {
    $(id).addEventListener("click", e => { if (e.target !== $(id)) return;
      if (id === "#settingsOverlay") $("#settingsClose").click();
      else $(id).hidden = true; });
  }
}

/* ---------- 启动 ---------- */
(async () => {
  state = await getState();
  applyTheme(state.theme ||
    (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark"));
  await applyBg();
  bind();
  render();
  tick(); setInterval(tick, 20000);
  $("#q").focus();
})();
