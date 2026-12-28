// Run storage/sync and service-worker startup against BOTH assembled packages.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
const dirs = ["extension", "store/dist"];
const root = path.resolve(import.meta.dirname, "..");
for (const dir of dirs) {
  const base = path.join(root, dir);
  const manifest = JSON.parse(fs.readFileSync(path.join(base, "manifest.json"),"utf8"));
  const isStore = dir === "store/dist";
  const menus = [], callbacks = {}, local = {}, sync = {};
  const area = data => ({
    get: async keys => Object.fromEntries((Array.isArray(keys) ? keys : [keys]).filter(k=>k in data).map(k=>[k,structuredClone(data[k])])),
    set: async value=>Object.assign(data,structuredClone(value)),
  });
  const chrome = {
    storage:{local:area(local),sync:area(sync)},
    runtime:{getManifest:()=>manifest,getURL:p=>p,onInstalled:{addListener:f=>callbacks.installed=f},onStartup:{addListener:f=>callbacks.startup=f},onMessage:{addListener:f=>callbacks.message=f}},
    contextMenus:{removeAll:f=>{menus.length=0;f()},create:m=>menus.push(m.id),onClicked:{addListener:f=>callbacks.click=f}},
    tabs:{create:async()=>{}},windows:{create:async()=>{}},
  };
  if (!isStore) {
    chrome.alarms={create:()=>{},onAlarm:{addListener:()=>{}}};
    chrome.notifications={create:()=>{},onClicked:{addListener:()=>{}}};
    chrome.action={setBadgeText:async()=>{},setBadgeBackgroundColor:async()=>{}};
  }
  let updaterFetchCount=0;
  const c=vm.createContext({chrome, URL, URLSearchParams, TextEncoder, console,
    fetch:async(url)=>{updaterFetchCount++; throw new Error("test/offline");}
  });
  c.importScripts=(...scripts)=>scripts.forEach(f=>vm.runInContext(fs.readFileSync(path.join(base,f),"utf8"),c,{filename:f}));
  vm.runInContext(fs.readFileSync(path.join(base,"background.js"),"utf8"),c,{filename:"background.js"});
  assert.equal(vm.runInContext('typeof checkUpdate === "function"',c),!isStore);
  callbacks.installed();
  assert.ok(menus.includes("save-page"));assert.ok(menus.includes("open"));
  assert.equal(menus.includes("check-update"),!isStore);
  const initial=await vm.runInContext("getState()",c);
  assert.ok(initial.tools.length>0);
  assert.equal(initial.bg.kind,"default");
  await vm.runInContext("(async()=>{const s=await getState();s.theme='dark';s.bg={kind:'url',url:'https://example.test/bg.png'};s.tools.push({id:'smoke',name:'Smoke',url:'https://example.test/',catId:s.categories[0].id,icon:'data:image/png;base64,abc'});s.pins.push('smoke');await saveState(s);})();",c);
  const next=await vm.runInContext("getState()",c);
  assert.equal(next.theme,"dark");assert.equal(next.bg.kind,"url");assert.ok(next.pins.includes("smoke"));
  const remote=await vm.runInContext("pullSync()",c);
  assert.equal(remote.tools.find(x=>x.id==="smoke").icon,"");
  assert.equal(remote.bg,undefined);
  // Verify a second browser profile can reseed from its sync data.
  delete local.toolboxState;
  const recovered=await vm.runInContext("getState()",c);
  assert.equal(recovered.theme,"dark");assert.ok(recovered.tools.some(x=>x.id==="smoke"));assert.ok(recovered.pins.includes("smoke"));
  assert.equal(recovered.bg.kind,"default");
  if(isStore) assert.equal(updaterFetchCount,0);
  console.log(dir+": service worker, seed, save/reload, sync recovery, and channel isolation passed");
}
