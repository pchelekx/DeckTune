import {verified} from "./verified.ts";
export type Report = {
  source:string; title:string; model:string; battery:string; minutes:number;
  fps:number; fpsLabel?:string; tdp:string|number|null; details:Record<string,string|number|boolean|null>; url:string;
};
export type Results = {rows:Report[]; errors:string[]; status:string[]};
export const modes=["Авто","Через Jina","Напрямую"];
const sources = {
  "Deck Verified Games":"https://api.github.com/search/issues?q=repo:DeckSettings/game-reports-steamos+is:issue+is:open+",
  ShareDeck:"https://sharedeck.games/api/experimental/reports?app_id=",
  SteamDeckHQ:"https://steamdeckhq.com/wp-json/wp/v2/game-reviews/?meta_key=steam_app_id&meta_value="
};
type Source=keyof typeof sources;
type Fetcher=(url:string,init:RequestInit & {excludedHeaders:string[]})=>Promise<Response>;
const num=(v:unknown)=>parseFloat(String(v))||0;
function clean(v:unknown){
  if(typeof v!=="string" && typeof v!=="number") return "";
  return String(v).slice(0,20000).replace(/<(?:br\b[^>]*|\/p|\/li)>/gi,"\n")
    .replace(/<[^>]*>/g,"").replace(/&amp;/g,"&").replace(/&#0?39;|&#8217;/g,"’")
    .replace(/&quot;/g,'"').replace(/&nbsp;/g," ").replace(/&#8211;/g,"–").trim().slice(0,6000);
}
function details(obj:Record<string,unknown>){
  return Object.fromEntries(Object.entries(obj).map(([k,v])=>[k,typeof v==="boolean"?v:clean(v)]));
}
export function parse(text:string,source:Source,id:string):Report[]{
  const body=text.trim().replace(/^Title:[\s\S]*?Markdown Content:\s*/,"");
  if(source==="Deck Verified Games" && body.length<=4000000 && body.startsWith("{")) return verified(body,id);
  if(body.length>4000000 || !body.startsWith("[")) throw Error("вместо данных пришла страница");
  const data=JSON.parse(body);
  const rows:Report[]=[];
  let matched=false;
  for(const item of data){
    if(source==="ShareDeck"){
      const r=item;
      if(String(r?.app_id)!==id) continue;
      matched=true;
      const model=r.device==="steamdeck_oled"?"OLED":r.device==="steamdeck_lcd"?"LCD":"";
      const watts=num(r.power_draw);
      const minutes=watts>0 && model ? Math.round((model==="OLED"?3000:2400)/watts):0;
      rows.push({source,model,minutes,battery:minutes?"≈ "+Math.floor(minutes/60)+" ч "+String(minutes%60).padStart(2,"0")+" мин":"",
        title:clean(r.user?.personaname),fps:num(r.average_framerate)||num(r.framerate_limit),
        tdp:clean(r.tdp_limit)||"Не указано",url:"https://sharedeck.games/reports?app_id="+id+"#report_"+num(r.id),
        details:details({"Средний FPS":r.average_framerate,"Лимит FPS":r.framerate_limit||"Нет",
          "Экран, Гц":r.screen_refresh_rate,"GPU, МГц":r.gpu_clock,"CPU, МГц":r.cpu_clock,
          "Расход, Вт":r.power_draw,"Графика":r.graphics_preset,
          "Разрешение":r.resolution_horizontal?num(r.resolution_horizontal)+" × "+num(r.resolution_vertical):"",
          "Фильтр":r.scaling_filter,"Half Rate Shading":r.halfrate_shading,"Proton":r.proton_version,
          "SteamOS":r.steamos_version,"Обновлено":clean(r.updated_at).slice(0,10),"Заметки":r.note})});
    } else {
      if(String(item?.acf?.steam_app_id)!==id) continue;
      matched=true;
      for(const entry of item.acf.steamos_settings||[]){
        const r=entry?.steamos_setting;
        if(!r || !/deck/i.test(r.device||"Steam Deck")) continue;
        const model=clean(r.device).toUpperCase().match(/LCD|OLED/)?.[0]||"";
        const perf=r.projected_battery_usage_and_temperature||{};
        const battery=clean(perf.gameplay_time);
        const minutes=Math.round(num(battery.match(/\d+(?:\.\d+)?/)?.[0])*(/min/i.test(battery)&&!/h/i.test(battery)?1:60));
        const fps=num(r.fps_cap)||num(clean(r.game_settings).match(/maximum fps:\s*(\d+)/i)?.[1]);
        rows.push({source,model,minutes,battery,fps,tdp:clean(r.tdp_limit),
          title:clean(r.title)||"Рекомендации редакции",
          url:/^https:\/\/steamdeckhq\.com\//.test(item.link)?String(item.link):"https://steamdeckhq.com/",
          details:details({"Лимит FPS":r.fps_cap,"Экран, Гц":r.fps_refresh_rate,"GPU, МГц":r.gpu_clock_frequency,
            "CPU, МГц":r.cpu_clock_frequency,"Расход":perf.wattage,"Температура":perf.temperatures,
            "Фильтр":r.scaling_filter,"Half Rate Shading":r.half_rate_shading,"Proton":r.proton_version,
            "Дата обзора":clean(item.date).slice(0,10),"Графика":r.game_settings})});
      }
    }
  }
  if(data.length && !matched) throw Error("не совпал App ID");
  return rows;
}

export async function lookupOnline(id:string,mode:number,fetcher:Fetcher,progress:(r:Results)=>void):Promise<Results>{
  if(!/^[1-9]\d{0,9}$/.test(id)) throw Error("App ID");
  const result:Results={rows:[],errors:[],status:[]};
  const routes=mode===1?[true]:mode===2?[false]:[false,true];
  await Promise.all((Object.keys(sources) as Source[]).map(async source=>{
    const log:string[]=[];
    for(const relay of routes){
      const route=relay?"Jina":"напрямую";
      const ctl=new AbortController();
      const timer=setTimeout(()=>ctl.abort(),relay?15000:6500);
      try {
        const response=await fetcher((relay?"https://r.jina.ai/":"")+sources[source]+id+(source==="Deck Verified Games"?"&per_page=50":""),{
          signal:ctl.signal,cache:"no-store",excludedHeaders:["Cookie","Authorization","Referer","Origin"]});
        if(!response.ok) throw Error("HTTP "+response.status);
        const rows=parse(await response.text(),source,id);
        result.rows.push(...rows);
        result.status.push(source+" · "+[...log,route+" · "+rows.length].join(" → "));
        progress({...result,rows:[...result.rows],status:[...result.status],errors:[...result.errors]});
        return;
      }catch(e){
        const msg=e instanceof Error?e.message:"";
        log.push(route+" · "+(ctl.signal.aborted?"тайм-аут":e instanceof SyntaxError?"ошибка JSON":
          /^(HTTP \d+|вместо данных|не совпал)/.test(msg)?msg:"ошибка сети"));
      }finally{clearTimeout(timer)}
    }
    result.errors.push(source+" · "+log.join(" → "));
  }));
  return result;
}
