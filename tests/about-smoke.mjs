// Both channels use the same About UI; the store must never fetch GitHub updates.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
for (const dir of ["extension","store/dist"]) {
 const base=path.resolve(import.meta.dirname,"..",dir);
 const manifest=JSON.parse(fs.readFileSync(path.join(base,"manifest.json"),"utf8"));
 const els={};
 const $=s=>els[s]??={hidden:false,textContent:"",innerHTML:""};
 $("#storeUpdatePanel").hidden=true;
 const urls=[];
 const c=vm.createContext({
  document:{querySelector:$},
  chrome:{runtime:{getManifest:()=>manifest,getURL:n=>"extension://"+n},action:{setBadgeText:async()=>{}},tabs:{create:()=>{}}},
  fetch:async u=>{urls.push(u);if(u.startsWith("extension://"))return {ok:true,text:async()=>fs.readFileSync(path.join(base,u.slice(12)),"utf8")};throw new Error("offline");},
  navigator:{userAgent:"Edg/"},setTimeout(){},
 });
 for(const file of ["common.js","updater.js","about.js"])vm.runInContext(fs.readFileSync(path.join(base,file),"utf8"),c,{filename:file});
 await new Promise(r=>setImmediate(r));
 assert.match($("#changelog").innerHTML,/1\.1\.1/);
 if(dir==="store/dist"){
  assert.equal($("#manualUpdatePanel").hidden,true);
  assert.equal($("#manualUpdateHint").hidden,true);
  assert.equal($("#storeUpdatePanel").hidden,false);
  assert.equal($("#storeCurrentVer").textContent,"v"+manifest.version);
  assert.ok(urls.every(u=>u.startsWith("extension://")));
 }else{
  assert.equal($("#manualUpdatePanel").hidden,false);
  assert.equal($("#storeUpdatePanel").hidden,true);
  assert.equal($("#currentVer").textContent,"v"+manifest.version);
  assert.ok(urls.some(u=>u.includes("raw.githubusercontent.com")));
 }
 console.log(dir+": shared About page, bundled changelog and channel-specific update controls passed");
}
