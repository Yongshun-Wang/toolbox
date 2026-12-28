"use strict";
const $ = s => document.querySelector(s);
let page = { title: "", url: "", icon: "" };
let state = null;
const esc = s => String(s ?? "").replace(/[&<>"']/g,
  c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

function fillCats(selectedId) {
  $("#cat").innerHTML =
    `<option value="__new">＋ 自定义分类…</option>` +
    state.categories.map(c =>
      `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join("");
  $("#cat").value = selectedId || state.categories[0]?.id || "__new";
}
// The toolbar action may be invoked on a protected browser page, where
// activeTab deliberately does not reveal URL/title/favicon metadata.
function webUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url : null;
  } catch { return null; }
}
function safeIcon(value) {
  if (typeof value !== "string") return "";
  return webUrl(value) || /^data:image\/(?:png|jpe?g|gif|webp|ico|x-icon|vnd\.microsoft\.icon|svg\+xml)[;,]/i.test(value)
    ? value : "";
}
function loadPageIcon(url, suppliedIcon) {
  const img = $("#pageIcon");
  const fallback = "icons/icon48.png";
  // Never persist an extension-local fallback URL: it won't survive across
  // installs or browser-account sync. Keep it solely in the popup.
  page.icon = "";
  const seedIcon = url && typeof SEED_ICONS !== "undefined"
    && Object.prototype.hasOwnProperty.call(SEED_ICONS, url.hostname)
    ? SEED_ICONS[url.hostname] : "";
  const sources = url ? [...new Set([safeIcon(suppliedIcon), safeIcon(seedIcon),
    url.origin + "/favicon.ico"].filter(Boolean))] : [];
  let index = 0;
  function next() {
    const candidate = sources[index++];
    // Install handlers before assigning src, including for cached data URLs.
    img.onload = candidate ? () => { page.icon = candidate; } : null;
    img.onerror = candidate ? next : null;
    img.src = candidate || fallback;
  }
  next();
}
async function init() {
  state = await getState();
  $("#ver").textContent = "v" + chrome.runtime.getManifest().version;
  const params = new URLSearchParams(location.search);
  let suppliedIcon = "";
  if (params.get("mode") === "save") {
    // Context-menu popups must use their explicit target, not this popup's tab.
    page.url = params.get("url") || "";
    page.title = params.get("title") || "";
    suppliedIcon = params.get("icon") || "";
  } else {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      page.url = tab?.url || "";
      page.title = tab?.title || "";
      suppliedIcon = tab?.favIconUrl || "";
    } catch { /* restricted page or unavailable tab */ }
  }
  const url = webUrl(page.url);
  page.title = page.title.trim() || (url?.hostname || "");
  $("#pageTitle").textContent = page.title || "当前页面无法保存";
  $("#pageUrl").textContent = url ? page.url : "请打开普通网页（HTTP 或 HTTPS）后再试。";
  $("#name").value = page.title;
  loadPageIcon(url, suppliedIcon);
  fillCats();
  $("#save").disabled = !url;
  if (!url) {
    $("#status").textContent = "当前页面无法保存（仅支持 http/https 网页）。";
  } else {
    const dup = state.tools.find(t => t.url === page.url);
    if (dup) $("#status").textContent =
      `已在工具箱中（${state.categories.find(c => c.id === dup.catId)?.name || ""}），再次保存会重复添加。`;
  }
  if (typeof checkUpdate !== "function") $("#aboutLabel").textContent = "关于";
  if (typeof checkUpdate === "function") checkUpdate().then(({ latest, hasUpdate }) => {
    if (hasUpdate)
      $("#updateBadge").innerHTML = `<span class="badge">新版 v${latest}</span>`;
  }).catch(() => {});
}
$("#cat").addEventListener("change", async e => {
  if (e.target.value !== "__new") return;
  const name = prompt("新分类名称（可以带 emoji，如 📚 学习）：");
  if (!name?.trim()) { fillCats(); return; }
  const cat = { id: uid(), name: name.trim() };
  state = await getState();
  state.categories.push(cat);
  await saveState(state);
  fillCats(cat.id);
});
$("#save").onclick = async () => {
  if (!webUrl(page.url)) {
    $("#status").textContent = "当前页面无法保存（仅支持 http/https 网页）。";
    return;
  }
  if ($("#cat").value === "__new") { $("#status").textContent = "先选择分类。"; return; }
  state = await getState();
  if (!state.categories.some(c => c.id === $("#cat").value)) {
    fillCats();
    $("#status").textContent = "分类已变更，请重新选择。";
    return;
  }
  state.tools.push({
    id: uid(),
    name: $("#name").value.trim() || page.title,
    desc: "", url: page.url, catId: $("#cat").value, icon: page.icon || ""
  });
  await saveState(state);
  const catName = state.categories.find(c => c.id === $("#cat").value)?.name;
  $("#status").textContent = `✅ 已保存到「${catName}」`;
  $("#save").disabled = true;
  setTimeout(() => window.close(), 900);
};
$("#open").onclick = () => {
  chrome.tabs.create({ url: chrome.runtime.getURL("newtab.html") });
  window.close();
};
$("#about").onclick = () => {
  chrome.tabs.create({ url: chrome.runtime.getURL("about.html") });
  window.close();
};
init().catch(() => {
  $("#save").disabled = true;
  $("#status").textContent = "读取工具箱失败，请重新打开弹窗。";
});
