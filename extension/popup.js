"use strict";
const $ = s => document.querySelector(s);
let page = { title: "", url: "", icon: "" };
let state = null;

function fillCats(selectedId) {
  $("#cat").innerHTML =
    `<option value="__new">＋ 自定义分类…</option>` +
    state.categories.map(c =>
      `<option value="${c.id}">${c.name.replace(/</g, "&lt;")}</option>`).join("");
  $("#cat").value = selectedId || state.categories[0]?.id || "__new";
}
async function init() {
  state = await getState();
  $("#ver").textContent = "v" + chrome.runtime.getManifest().version;
  const params = new URLSearchParams(location.search);
  if (params.get("mode") === "save" && params.get("url")) {
    page.url = params.get("url");
    page.title = params.get("title") || "";
  } else {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    page = { title: tab?.title || "", url: tab?.url || "", icon: tab?.favIconUrl || "" };
  }
  if (!page.title && page.url) {
    try { page.title = new URL(page.url).hostname; } catch { page.title = page.url; }
  }
  if (!page.icon && page.url) {
    try {
      page.icon = "https://www.google.com/s2/favicons?domain=" +
        new URL(page.url).hostname + "&sz=64";
    } catch { /* ignore */ }
  }
  $("#pageTitle").textContent = page.title || "（无标题）";
  $("#pageUrl").textContent = page.url;
  $("#pageIcon").src = page.icon;
  $("#name").value = page.title;
  fillCats();
  const dup = state.tools.find(t => t.url === page.url);
  if (dup) $("#status").textContent =
    `已在工具箱中（${state.categories.find(c => c.id === dup.catId)?.name || ""}），再次保存会重复添加。`;
  checkUpdate().then(({ latest, hasUpdate }) => {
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
  if (!page.url || !/^https?:/.test(page.url)) {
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
init();
