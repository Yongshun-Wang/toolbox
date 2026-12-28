"use strict";
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g,
  c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

function renderChangelog(changelog, current) {
  $("#changelog").innerHTML = changelog.length
    ? changelog.map(c =>
        `<h3>v${esc(c.version)} ${esc(c.date)}${c.version === current ? "（当前）" : ""}</h3>` +
        `<ul>${c.notes.map(n => `<li>${esc(n)}</li>`).join("")}</ul>`).join("")
    : '<p class="muted">暂无更新日志。</p>';
}
async function bundledChangelog() {
  const res = await fetch(chrome.runtime.getURL("CHANGELOG.md"));
  if (!res.ok) throw new Error("读取更新日志失败");
  return parseChangelog(await res.text());
}
async function refresh() {
  $("#currentVer").textContent = "v" + chrome.runtime.getManifest().version;
  $("#latestVer").textContent = "检查中…";
  $("#status").textContent = "";
  try {
    const { current, latest, hasUpdate, changelog } = await checkUpdate();
    $("#latestVer").textContent = "v" + latest;
    $("#updateBadge").innerHTML = hasUpdate
      ? '<span class="badge">有新版本</span>'
      : '<span class="badge ok">已是最新</span>';
    $("#updateBtn").disabled = !hasUpdate;
    $("#updateBtn").textContent = hasUpdate ? `一键更新到 v${latest}` : "已是最新版本";
    if (!hasUpdate) chrome.action.setBadgeText({ text: "" });
    renderChangelog(changelog.length ? changelog : await bundledChangelog(), current);
  } catch {
    $("#latestVer").textContent = "获取失败";
    $("#status").textContent = "无法连接 GitHub 仓库，请检查网络或代理后重试。";
    try { renderChangelog(await bundledChangelog(), chrome.runtime.getManifest().version); }
    catch { $("#changelog").textContent = "暂无更新日志。"; }
  }
}
if (typeof checkUpdate === "function") {
  $("#checkBtn").onclick = refresh;
  $("#updateBtn").onclick = () => {
    chrome.tabs.create({ url: DOWNLOAD_URL });           // 1. 下载新版 zip
    const extPage = /Edg\//.test(navigator.userAgent)
      ? "edge://extensions" : "chrome://extensions";
    setTimeout(() => chrome.tabs.create({ url: extPage }), 800); // 2. 打开扩展管理页
    $("#status").innerHTML =
      "已开始下载并打开扩展管理页。最后两步：① 把下载的 zip 解压，覆盖原来的扩展文件夹；" +
      "② 在扩展管理页点 sunshine起始页 卡片上的刷新按钮。你的工具、分类和背景都会保留。";
  };
  refresh();
} else {
  $("#manualUpdatePanel").hidden = true;
  $("#manualUpdateHint").hidden = true;
  $("#storeUpdatePanel").hidden = false;
  $("#sourceLabel").textContent = "源码与支持：";
  const current = chrome.runtime.getManifest().version;
  $("#storeCurrentVer").textContent = "v" + current;
  bundledChangelog().then(notes => renderChangelog(notes, current)).catch(() => {
    $("#changelog").textContent = "暂无更新日志。";
  });
}
