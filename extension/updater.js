"use strict";
/* GitHub/manual distribution updater (store builds do not include this implementation). */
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
