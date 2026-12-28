"use strict";
/* 后台：扩展图标右键菜单、网页右键保存、自动检查更新并推送提醒 */
importScripts("seed.js", "common.js", "updater.js");
const manualUpdates = typeof checkUpdate === "function";

function createMenus() {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: "about", title: "ℹ️ 关于sunshine起始页",
      contexts: ["action"] });
    if (manualUpdates) chrome.contextMenus.create({ id: "check-update", title: "🔄 检查更新",
      contexts: ["action"] });
    chrome.contextMenus.create({ id: "open", title: "☀️ 打开sunshine起始页",
      contexts: ["action"] });
    chrome.contextMenus.create({ id: "save-page", title: "📌 保存到sunshine起始页…",
      contexts: ["page", "link"] });
  });
}
async function notify(title, message) {
  chrome.notifications.create("toolbox-" + Date.now(), {
    type: "basic", iconUrl: "icons/icon128.png", title, message
  });
}
async function runUpdateCheck(manual) {
  try {
    const { current, latest, hasUpdate, changelog } = await checkUpdate();
    if (hasUpdate) {
      await chrome.action.setBadgeText({ text: "NEW" });
      await chrome.action.setBadgeBackgroundColor({ color: "#e5484d" });
      const { notifiedVersion } = await chrome.storage.local.get("notifiedVersion");
      if (manual || notifiedVersion !== latest) {
        const notes = changelog.find(c => c.version === latest)?.notes[0] || "";
        await notify(`工具箱有新版本 v${latest}`,
          `当前 v${current}。${notes} 点击查看更新内容并下载。`);
        await chrome.storage.local.set({ notifiedVersion: latest });
      }
    } else {
      await chrome.action.setBadgeText({ text: "" });
      if (manual) await notify("工具箱已是最新版本", `当前版本 v${current}。`);
    }
    return { current, latest, hasUpdate };
  } catch {
    if (manual) await notify("检查更新失败", "无法连接 GitHub 仓库，请检查网络或代理。");
    return null;
  }
}

chrome.runtime.onInstalled.addListener(() => {
  createMenus();
  if (manualUpdates) {
    chrome.alarms.create("check-update", { periodInMinutes: 60 * 12 });
    runUpdateCheck(false);
  }
});
chrome.runtime.onStartup.addListener(() => { createMenus(); if (manualUpdates) runUpdateCheck(false); });
if (manualUpdates) {
  chrome.alarms.onAlarm.addListener(a => {
    if (a.name === "check-update") runUpdateCheck(false);
  });
  chrome.notifications.onClicked.addListener(() => {
    chrome.tabs.create({ url: chrome.runtime.getURL("about.html") });
  });
}
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId === "about") {
    chrome.tabs.create({ url: chrome.runtime.getURL("about.html") });
  } else if (info.menuItemId === "open") {
    chrome.tabs.create({ url: chrome.runtime.getURL("newtab.html") });
  } else if (manualUpdates && info.menuItemId === "check-update") {
    const r = await runUpdateCheck(true);
    if (r?.hasUpdate)
      chrome.tabs.create({ url: chrome.runtime.getURL("about.html") });
  } else if (info.menuItemId === "save-page") {
    const url = info.linkUrl || info.pageUrl || tab?.url || "";
    const title = info.linkUrl ? "" : (tab?.title || "");
    const icon = info.linkUrl ? "" : (tab?.favIconUrl || "");
    const params = new URLSearchParams({ mode: "save", url, title, icon });
    chrome.windows.create({
      url: chrome.runtime.getURL("popup.html") + "?" + params,
      type: "popup", width: 360, height: 520
    });
  }
});
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (manualUpdates && msg.type === "checkUpdate") {
    runUpdateCheck(false).then(sendResponse);
    return true;
  }
});
