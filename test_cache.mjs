import assert from "node:assert/strict";
import { fresh, loadCache, mergeRows, clearCache, cacheBytes, storeEntry } from "./src/cache.ts";
import { lookupOnline, parse } from "./src/network.ts";
const store = new Map([["decktune.presets.1","keep"],["decktune.favorites.1","keep"],
  ["decktune.search","launch"],["decktune.mode","2"],["decktune.updateAlerts","off"]]);
let scans=0;
globalThis.localStorage = {
  get length(){return store.size}, key:i=>{scans++;return [...store.keys()][i]},
  getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)
};
const [r]=parse('[{"app_id":1,"id":2,"average_framerate":40}]',"ShareDeck","1");
const changed={...r,fps:50};
assert.deepEqual(mergeRows([r],[changed,changed]),[changed]);
assert.deepEqual(mergeRows([r],[]),[r]);
const hq={...r,source:"SteamDeckHQ",url:"https://steamdeckhq.com/a",title:"A"};
const b={...hq,title:"B"};
assert.deepEqual(mergeRows([hq,b],[{...hq,tdp:6}]),[{...hq,tdp:6},b]);
const old={time:Date.now(),rows:[r],etag:'"abc"'};
assert(fresh(old));
assert(!fresh(old,old.time+21600000));
assert(!fresh({...old,rows:[]},old.time+1800000));
assert(storeEntry("1","ShareDeck",old));
assert.deepEqual(loadCache("1",["ShareDeck"]).ShareDeck,old);
assert.deepEqual(loadCache("2",["ShareDeck"]),{});
assert.deepEqual(loadCache("1",[]),{});
let seen=[];
const same=await lookupOnline("1",0,async (url,init)=>{
  seen.push(init.headers);
  return new Response(null,{status:304});
},()=>{},["ShareDeck"],undefined,{ShareDeck:old});
assert.deepEqual(seen,[{"If-None-Match":old.etag}]);
assert.deepEqual(same.rows,[r]);
seen=[];
await lookupOnline("1",1,async (url,init)=>{
  seen.push(init.headers);
  return Response.json([]);
},()=>{},["ShareDeck"],undefined,{ShareDeck:old});
assert.deepEqual(seen,[undefined]);
const initialBytes=cacheBytes();
assert(initialBytes>0);
scans=0;
assert(storeEntry("1","ShareDeck",old));
assert.equal(cacheBytes(),initialBytes);
assert(storeEntry("2","ShareDeck",old));
assert.equal(cacheBytes(),2*initialBytes);
assert.equal(scans,0);
const large={...r, title:"x".repeat(800000)};
assert(storeEntry("3","ShareDeck",{time:1,rows:[large]}));
assert(storeEntry("4","ShareDeck",{time:2,rows:[large]}));
assert.equal(loadCache("3",["ShareDeck"]).ShareDeck,undefined);
assert(loadCache("4",["ShareDeck"]).ShareDeck);
assert(cacheBytes()<=3*1024*1024);
const setItem = localStorage.setItem;
localStorage.setItem = () => { throw Error("Quota exceeded"); };
assert.equal(storeEntry("5","ShareDeck",{time:3,rows:[large]}),false);
assert(loadCache("4",["ShareDeck"]).ShareDeck);
localStorage.setItem = setItem;
assert(clearCache());
assert.equal(cacheBytes(),0);
assert.equal(store.get("decktune.presets.1"),"keep");
assert.equal(store.get("decktune.favorites.1"),"keep");

let tick, calls=0, offline=false;
const notices=[];
globalThis.SteamClient={Settings:{GetCurrentLanguage:async()=>"english"}};
globalThis.setInterval=fn=>{tick=fn};
globalThis.SP_REACT={};
globalThis.SP_JSX={jsx:()=>null,jsxs:()=>null};
globalThis.DFL={Router:{MainRunningApp:{appid:1}}};
globalThis.window={__DECKY_SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED_deckyLoaderAPIInit:{
  connect:()=>({_version:3,callable:()=>async()=>"OLED",
    toaster:{toast:v=>notices.push(v.body)},
    fetchNoCors:async url=>{
      calls++;
      if(offline) throw Error();
      if(url.includes("api.github.com"))return Response.json({items:[]});
      return Response.json(url.includes("sharedeck.games")?[{app_id:1,id:2,average_framerate:40}]:[]);
    }})
}};
async function launch(n){
  const plugin=(await import("./dist/index.js?cache="+n)).default();
  await new Promise(resolve=>setImmediate(resolve));
  tick();
  await new Promise(resolve=>setImmediate(resolve));
  plugin.onDismount();
}
await launch(1);
assert.equal(calls,3);
offline=true;
await launch(2);
assert.equal(calls,3);
const saved=loadCache("1",["ShareDeck"]).ShareDeck;
storeEntry("1","ShareDeck",{...saved,time:1});
await launch(3);
assert.equal(calls,4);
assert.deepEqual(loadCache("1",["ShareDeck"]).ShareDeck.rows,[r]);
assert.equal(notices.length,3);
assert.equal(new Set(notices).size,1);
console.log("Offline restart, per-source expiry, merge, HTTP 304, relay isolation and purge OK");
