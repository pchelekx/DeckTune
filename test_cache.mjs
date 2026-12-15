import assert from "node:assert/strict";
import { fresh, loadCache, mergeRows, clearCache, cacheBytes, storeEntry } from "./src/cache.ts";
import { lookupOnline, parse } from "./src/network.ts";
const store = new Map([["decktune.presets.1","keep"],["decktune.favorites.1","keep"],
  ["decktune.search","launch"],["decktune.mode","2"],["decktune.updateAlerts","off"]]);
globalThis.localStorage = {
  get length(){return store.size}, key:i=>[...store.keys()][i],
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
assert(cacheBytes()>0);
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
