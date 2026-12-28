// Node-only DOM/media mocks: exercise shared app startup, settings controls and persistence in both channels.
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
for (const dir of ["extension", "store/dist"]) {
  const base=path.resolve(import.meta.dirname,"..",dir);
  const manifest=JSON.parse(fs.readFileSync(path.join(base,"manifest.json"),"utf8"));
  const elements={}; const eventHandlers={}; const records={}; const saves=[];
  class Element {
    constructor(tag="DIV") {this.tagName=tag.toUpperCase();this.value="";this.textContent="";this.hidden=true;this.disabled=false;this.style={};this.dataset={};this.children=[];this.listeners={};}
    addEventListener(name,fn){this.listeners[name]=fn;}
    focus(){}
    click(){return this.onclick?.();}
    replaceChildren(...n){this.children=n;}
    append(n){this.children.push(n);}
    get firstElementChild(){return this.children[0]||null;}
    set innerHTML(html){this._html=html;this.children=html.startsWith("<video")?[new Element("video")]:html.startsWith("<img")?[new Element("img")]:[];}
    get innerHTML(){return this._html||"";}
    set src(s){this._src=s;queueMicrotask(()=>s.includes("invalid")?this.onerror?.():this.tagName==="VIDEO"?this.onloadeddata?.():this.onload?.());}
    get src(){return this._src;}
    cloneNode(){const e=new Element(this.tagName);e._src=this._src;return e;}
    get classList(){return {toggle(){},contains(){return false;}};}
  }
  const $=id=>elements[id]??=new Element();
  const doc={querySelector:$,querySelectorAll:()=>[],addEventListener:(n,f)=>eventHandlers[n]=f,createElement:t=>new Element(t),documentElement:{dataset:{}},body:new Element("body")};
  const init={categories:[{id:"testcat",name:"Test"}],tools:[{id:"one",name:"One",desc:"",url:"https://one.test/",catId:"testcat",icon:""}],pins:["one"],theme:"light",bg:{kind:"default"}};
  let permissionRequests=0;
  const chrome={runtime:{getManifest:()=>manifest},storage:{onChanged:{addListener(){}}},permissions:{request:async()=>{permissionRequests++;return false;}}};
  const c=vm.createContext({document:doc,chrome,URL,File,Blob,TextEncoder,console,Date,queueMicrotask,
    getState:async()=>structuredClone(init),saveState:async state=>saves.push(structuredClone(state)),uid:()=>String(Math.random()),
    SEED_ICONS:{},DEFAULT_BG:"data:image/png;base64,default",
    matchMedia:()=>({matches:true}),setTimeout,clearTimeout,setInterval(){},
    localStorage:{getItem:()=>null},location:{assign(){}},innerWidth:1200,innerHeight:800});
  vm.runInContext(fs.readFileSync(path.join(base,"app.js"),"utf8"),c,{filename:"app.js"});
  await new Promise(r=>setImmediate(r));
  assert.match($("#main").innerHTML,/One/);
  assert.match($("#bg").innerHTML,/default/);
  vm.runInContext("idb.set=async(k,v)=>_records[k]=v; idb.get=async(k)=>_records[k]; idb.del=async(k)=>delete _records[k];",Object.assign(c,{_records:records}));
  $("#settingsBtn").click();
  assert.equal($("#settingsOverlay").hidden,false);
  assert.equal($("#bgKind").textContent,"默认背景");
  await vm.runInContext("changeBg('https://example.test/online.gif')",c);
  assert.equal($("#bgKind").textContent,"在线背景");
  assert.match($("#bg").innerHTML,/online.gif/);
  await vm.runInContext("changeBg('https://example.test/invalid.png')",c);
  assert.match($("#bgStatus").textContent,/无法应用/);
  assert.match($("#bg").innerHTML,/online.gif/);
  await vm.runInContext("changeBg(new File(['image'], 'demo.png', {type:'image/png'}))",c);
  assert.equal($("#bgKind").textContent,"本地背景");
  assert.ok(records.bgBlob.blob);
  await vm.runInContext("changeBg(new File(['video'], 'demo.mp4', {type:'video/mp4'}))",c);
  assert.match($("#bg").innerHTML,/video/);
  assert.equal($("#bgThumb").children[0].tagName,"VIDEO");
  await vm.runInContext("importData(new File([JSON.stringify({categories:[{id:'importcat',name:'Imported'}],tools:[{name:'Imported link',url:'https://import.test/',catId:'importcat'}]})],'import.json'))",c);
  assert.equal(vm.runInContext("state.bg.kind",c),"local");
  assert.ok(vm.runInContext("state.pins.includes('one')",c));
  assert.equal(vm.runInContext("state.tools.length",c),2);
  await $("#bgReset").click();
  assert.equal($("#bgKind").textContent,"默认背景");
  assert.equal(records.bgBlob,undefined);
  $("#settingsClose").click();
  assert.equal($("#settingsOverlay").hidden,true);
  assert.ok(saves.length>=4);
  if (dir==="store/dist") {
    $("#fUrl").value="https://example.test/";
    await vm.runInContext("autoFetch()",c);
    assert.equal(permissionRequests,1);assert.match($("#fetchStatus").textContent,/未授权/);
  }
  console.log(dir+": new tab startup, background panel, online/local image and video, invalid URL, reset, import preservation, and store permission behavior passed");
}
