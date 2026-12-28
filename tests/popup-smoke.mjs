// Node-only MV3 popup behavior smoke test (Chrome/Edge API and DOM mocks).
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
const code = fs.readFileSync(new URL("../extension/popup.js", import.meta.url), "utf8");
const FALLBACK = "icons/icon48.png";
async function popup({ tab, search = "", seed = {}, queryError = false, updater = false, stateError = false } = {}) {
  const elems = {};
  const state = {categories: [{id: "cat", name: "分类"}], tools: []};
  let queryCalls = 0;
  const $ = selector => elems[selector] ??= { disabled: true, textContent: "", innerHTML: "", value: "", src: FALLBACK, addEventListener() {} };
  const context = {
    document: {querySelector: $}, location: {search}, URL, URLSearchParams, SEED_ICONS: seed,
    chrome: {
      runtime: {getManifest: () => ({version: "1.1.1"}), getURL: path => path},
      tabs: {query: async () => {
        queryCalls++;
        if (queryError) throw new Error("access denied");
        return tab ? [tab] : [];
      }, create() {}}
    },
    getState: async () => { if (stateError) throw new Error("storage unavailable"); return state; },
    saveState: async () => {}, uid: () => "unique", setTimeout: () => {}, window: {close() {}}
  };
  if (updater) context.checkUpdate = async () => ({latest:"2.0.0", hasUpdate:true});
  vm.createContext(context);
  await vm.runInContext(code, context);
  return {elems, state, queryCalls, $, readPage: () => vm.runInContext("page", context)};
}
{
  const p = await popup({tab:{url:"https://example.org/path",title:"Example",favIconUrl:"https://example.org/special.png"}});
  assert.equal(p.$("#name").value, "Example");
  assert.equal(p.$("#save").disabled, false);
  assert.equal(p.$("#pageIcon").src, "https://example.org/special.png");
  p.$("#pageIcon").onload();
  await p.$("#save").onclick();
  assert.equal(p.state.tools[0].icon, "https://example.org/special.png");
  assert.equal(p.$("#aboutLabel").textContent, "关于");
}
{
  const p = await popup({tab:{url:"https://example.org/path",title:" ",favIconUrl:"https://example.org/broken.ico"}, seed:{"example.org":"data:image/png;base64,eA=="}});
  assert.equal(p.$("#pageTitle").textContent, "example.org");
  p.$("#pageIcon").onerror();
  assert.equal(p.$("#pageIcon").src, "data:image/png;base64,eA==");
  p.$("#pageIcon").onerror();
  assert.equal(p.$("#pageIcon").src, "https://example.org/favicon.ico");
  p.$("#pageIcon").onerror();
  assert.equal(p.$("#pageIcon").src, FALLBACK);
  assert.equal(p.$("#pageIcon").onerror, null);
  await p.$("#save").onclick();
  assert.equal(p.state.tools[0].icon, "");
  assert.equal(p.state.tools[0].name, "example.org");
}
for (const options of [{}, {tab:{url:"edge://newtab/",title:"新建标签页",favIconUrl:"edge://favicon/"}}, {queryError:true}, {search:"?mode=save"}]) {
  const p = await popup(options);
  assert.equal(p.$("#pageIcon").src, FALLBACK);
  assert.equal(p.$("#save").disabled,true);
  assert.match(p.$("#status").textContent,/无法保存/);
  await p.$("#save").onclick();
  assert.equal(p.state.tools.length, 0);
}
{
  const p = await popup({search:"?mode=save&url=https%3A%2F%2Fsite.test%2Fpost&title=&icon=https%3A%2F%2Fsite.test%2Fcustom.png", tab:{url:"https://wrong.test",title:"Wrong"}});
  assert.equal(p.queryCalls,0);
  assert.equal(p.$("#name").value,"site.test");
  assert.equal(p.$("#pageIcon").src,"https://site.test/custom.png");
  p.$("#pageIcon").onload();
  await p.$("#save").onclick();
  assert.equal(p.state.tools[0].url,"https://site.test/post");
  assert.equal(p.state.tools[0].icon,"https://site.test/custom.png");
}
{
  const p = await popup({tab:{url:"https://site.test",favIconUrl:"chrome-extension://attacker/icon.png"}, updater:true});
  assert.equal(p.$("#pageIcon").src,"https://site.test/favicon.ico");
  assert.match(p.$("#updateBadge").innerHTML,/2\.0\.0/);
}
{
  const p = await popup({stateError:true});
  assert.match(p.$("#status").textContent,/读取工具箱失败/);
  assert.equal(p.$("#save").disabled,true);
}
console.log("popup smoke: 9 scenarios passed");
