import pkg from "../package.json";
import {checkUpdates,download,releases} from "./updates";
import {readChoice, fallback, steamLanguage, translate, type Choice} from "./language";
import {reportForm} from "./verified";
import { Focusable, ButtonItem, PanelSection, PanelSectionRow, Navigation, Router } from "@decky/ui";
import { callable, definePlugin, toaster, fetchNoCors } from "@decky/api";
import { useEffect, useState } from "react";
import { FaSlidersH } from "react-icons/fa";

import { lookupOnline, sourceNames, modes, type Results, type Report } from "./network";
const installedTag="v"+pkg.version+(pkg.releaseChannel?"-"+pkg.releaseChannel:"");
let updateRequest:AbortController|undefined;
type Search="manual"|"panel"|"launch";
const searchNames={manual:"Вручную",panel:"При открытии",launch:"При запуске игры"};
const nextSearch={manual:"panel",panel:"launch",launch:"manual"} as const;
function readSearch():Search{
  const v=readSetting("search");
  return v==="launch" || v==="panel"?v:"manual";
}
type State = Results & {release?:string; search:Search; enabled:typeof sourceNames; relay:boolean; checked:boolean; id:string; game:string; busy:boolean; mode:number; model:string; choice:Choice; detected:string; notify:boolean; initialSort:number; saveFailed:boolean};

const device = callable<[],string>("device");
const sample = callable<[],string>("sample");
function readSetting(key:string){
  try{return localStorage.getItem("decktune."+key)}catch{return null}
}
function save(key:string,value:string){
  try{localStorage.setItem("decktune."+key,value);update({saveFailed:false})}
  catch{update({saveFailed:true})}
}
const relayAllowed=readSetting("relayConsent")==="yes";
let state:State = {search:readSearch(),relay:relayAllowed,checked:false,
  enabled:sourceNames.filter(name=>readSetting(name)!=="off"),choice:readChoice(),detected:fallback(),notify:readSetting("notify")!=="off",
  initialSort:[0,1,2,3,4].find(n=>String(n)===readSetting("sort"))??0,saveFailed:false,id:"",game:"",busy:false,status:[],mode:relayAllowed?([0,1,2].find(i=>String(i)===readSetting("mode"))??2):2,model:"",rows:[],errors:[]};
const listeners = new Set<(s:State)=>void>();
function t(text:string){
  return translate(state.choice==="auto"?state.detected:state.choice,text);
}
function diagnostic(text:string){
  return text.split(/( · | → )/).map(t).join("");
}
let sequence = 0;
let active:AbortController|undefined;
function resetSearch(){
  sequence++;
  active?.abort();
  update({busy:false,checked:false,rows:[],status:[],errors:[]});
}
function panelLookup(){
  if(state.search==="panel" && state.id && !state.busy && !state.checked && state.enabled.length)
    void lookup(state.id,state.game,true);
}
function update(patch:Partial<State>) {
  state = {...state,...patch};
  listeners.forEach(fn=>fn(state));
}

async function lookup(id:string,game:string,refresh=false) {
  active?.abort();
  active=new AbortController();
  const request = ++sequence;
  update({id,game,busy:!!id,status:[],errors:[],rows:[]});
  if (!id || !state.enabled.length || (!refresh && state.search!=="launch")){
    update({busy:false,checked:false});
    return;
  }
  update({checked:true});
  let data:Results;
  try { data = await lookupOnline(id,state.relay?state.mode:2,fetchNoCors,partial=>{
    if(request===sequence) update(partial);
  },state.enabled,active.signal); }
  catch { data = {rows:[],errors:["Ошибка DeckTune"],status:[]}; }
  if(request !== sequence) return;
  update({...data,busy:false});
  if(!refresh && state.notify) toaster.toast({
    title:"DeckTune · "+game,
    body:data.rows.length ? t("Есть настройки для этой игры")+" · "+data.rows.length :
      data.errors.length ? t("Не удалось проверить все источники") :
      t("Настроек пока нет. Добавьте отчёт в DeckTune"),
    duration:5500, playSound:false
  });
}

function poll(){
  const app = Router.MainRunningApp;
  const n = Number(app?.appid);
  const id = n>0 && n<2147483648 && ![228980,1070560,1391110,1493710,1887720].includes(n) ? String(n) : "";
  if (state.id !== id) void lookup(id,app?.display_name || id);
}

async function checkRelease(){
  if(updateRequest)return;
  const ctl=new AbortController();
  updateRequest=ctl;
  update({release:"pending"});
  try{
    const tag=await checkUpdates(installedTag,fetchNoCors,ctl);
    if(updateRequest===ctl) update({release:tag||"current"});
  }catch{
    if(updateRequest===ctl) update({release:"failed"});
  }finally{if(updateRequest===ctl)updateRequest=undefined}
}
function updatePanel(s:State){
  const tag=s.release?.startsWith("v")?s.release:"";
  return <PanelSection title={t("Обновления")+" · "+installedTag}>
    <PanelSectionRow><div style={{fontSize:13,lineHeight:1.5}}>
      {t("Проверка вручную через GitHub. Видно ваш IP, App ID не передаётся.")}
      {s.release && <p>{tag?t("Доступна версия")+" "+tag:
        t(s.release==="pending"?"Проверяем…":s.release==="current"?"Новых версий нет":"Не удалось проверить обновления")}</p>}
    </div></PanelSectionRow>
    {s.release!=="pending" && action(t("Проверить обновления"),()=>void checkRelease())}
    {tag && action(t("Скачать ZIP")+" ↗",()=>open(download(tag)))}
    {tag && <PanelSectionRow>{t("Установите ZIP через Developer в Decky без распаковки.")}</PanelSectionRow>}
    {(tag||s.release==="failed") && action(t("Открыть релизы")+" ↗",()=>open(tag?releases+"/tag/"+tag:releases))}
  </PanelSection>
}
function settingsPanel(s:State,back:()=>void){
  const next=({auto:"ru",ru:"en",en:"auto"} as const)[s.choice];
  const language=s.choice==="auto"?t("Как в Steam")+" ("+s.detected.toUpperCase()+")":s.choice==="ru"?"Русский":"English";
  return <><PanelSection title={t("Настройки")}>
    {action("‹ "+t("Назад"),back)}
    {action(t("Язык")+" · "+language,()=>{save("language",next);update({choice:next})})}
    {action(t("Уведомления")+" · "+t(s.notify?"Вкл":"Выкл"),()=>{
      save("notify",s.notify?"off":"on");update({notify:!s.notify});
    })}
    {action(t("По умолчанию")+" · "+t(sorts[s.initialSort]),()=>{
      const initialSort=(s.initialSort+1)%sorts.length;
      save("sort",String(initialSort));update({initialSort});
    })}
    {s.saveFailed && <PanelSectionRow>{t("Не удалось сохранить выбор")}</PanelSectionRow>}
  </PanelSection>{updatePanel(s)}{networkPanel(s)}</>;
}
function networkPanel(s:State){
  return <PanelSection title={t("Сеть")+(s.id?" · ID "+s.id:"")}>
    <PanelSectionRow><p style={{fontSize:13}}>{t("Выбранные сайты получают ваш IP и App ID. По умолчанию поиск запускается кнопкой.")}</p></PanelSectionRow>
    {action(t("Поиск")+" · "+t(searchNames[s.search]),()=>{
      const search=nextSearch[s.search];
      resetSearch();save("search",search);update({search});
    })}
    {sourceNames.map(name=>action(name+" · "+t(s.enabled.includes(name)?"Вкл":"Выкл"),()=>{
      const wasEnabled=s.enabled.includes(name);
      resetSearch();save(name,wasEnabled?"off":"on");
      update({enabled:wasEnabled?s.enabled.filter(n=>n!==name):[...s.enabled,name]});
    },name))}
    <PanelSectionRow><p style={{fontSize:13}}>{t("Jina увидит ваш IP и App ID.")}</p></PanelSectionRow>
    {action(t(s.relay?"Запретить Jina":"Разрешить Jina"),()=>{
      resetSearch();save("relayConsent",s.relay?"no":"yes");
      const mode=s.relay?2:0;
      save("mode",String(mode));update({relay:!s.relay,mode});
    })}
    {s.relay && action(t("Подключение")+" · "+t(modes[s.mode]),()=>{
      const mode=(s.mode+1)%modes.length;
      save("mode",String(mode));
      update({mode});
      resetSearch();
    })}
    <PanelSectionRow><div style={{fontSize:13,lineHeight:1.55,overflowWrap:"anywhere"}}>
      {s.mode===0?t("При ошибке сайт запрашивается через Jina.")+" ":s.mode===1?t("Все отчёты через Jina.")+" ":t("Только прямые запросы.")+" "}

      {s.status.map(v=><div key={v} style={{color:"#78e7c7"}}>{diagnostic(v)}</div>)}
      {s.errors.map(v=><div key={v} style={{color:"#ffba91"}}>{diagnostic(v)}</div>)}
    </div></PanelSectionRow>
  </PanelSection>
}
const sorts=["Моя модель","Больше времени","Выше FPS","OLED первыми","LCD первыми"];
function badge(kind:string){
  return <strong style={{color:kind==="OLED"?"#ff973d":kind==="LCD"?"#57baff":"#b3c2ce"}}>
    {kind || t("Модель не указана")}</strong>;
}
function power(v:Report["tdp"]){
  if(v==="No" || v==="Disabled") return t("Без лимита");
  return Number(v)>0 ? v+" "+t("Вт") : t(String(v || "—"));
}
function action(label:React.ReactNode,fn:()=>void,key?:string){
  return <PanelSectionRow key={key}><ButtonItem layout="below" onClick={fn}>
    {label}
  </ButtonItem></PanelSectionRow>;
}
function open(url:string){
  Navigation.NavigateToExternalWeb(url);
}
function Content(){
  const [s,set] = useState(state);
  useEffect(()=>{listeners.add(set);set(state);panelLookup();return ()=>{listeners.delete(set)}},[]);
  return <Game key={s.id} s={s}/>;
}
function Game({s}:{s:State}){
  const [sort,change] = useState(s.initialSort);
  useEffect(()=>change(s.initialSort),[s.initialSort]);
  const [settings,configure]=useState(false);
  const [selected,select] = useState<Report>();
  const [posting,post] = useState(false);
  const [reading,show] = useState("");
  const [limit,more] = useState(10);
  const target = sort===3?"OLED":sort===4?"LCD":s.model;
  const score = (r:Report)=>sort===1?r.minutes:sort===2?r.fps:
    target && r.model===target ? 2 : r.model?1:0;
  const rows = [...s.rows].sort((a,b)=>score(b)-score(a));
  const measure = ()=>sample().then(v=>show(v||t("Отключите зарядку. Если датчик недоступен, используйте оверлей SteamOS."))).catch(()=>show(t("Нет показаний")));
  const head = <PanelSection title="DeckTune">
    <PanelSectionRow><div style={{padding:"6px 0 12px",overflowWrap:"anywhere"}}>
      <div style={{fontSize:18,fontWeight:700}}>{s.game || t("Запустите игру Steam")}</div>
      <div style={{fontSize:13,marginTop:5}}>{t("Ваш Deck")} · {badge(s.model)}</div>
    </div></PanelSectionRow>
    {!posting && !selected && action("⚙ "+t("Настройки"),()=>configure(true))}
  </PanelSection>;
  useEffect(()=>{if(!settings)panelLookup()},[s.id,settings]);
  if(settings) return settingsPanel(s,()=>{configure(false);panelLookup()});
  if(!s.id) return <>{head}<PanelSection><PanelSectionRow>{t("Здесь появятся настройки запущенной игры. Для поиска DeckTune отправляет её App ID в ShareDeck, SteamDeckHQ и GitHub (Deck Verified Games).")}</PanelSectionRow></PanelSection></>;
  if(posting) return <>{head}<PanelSection title={t("Мой отчёт")}>
    {action("‹ "+t("К профилям"),()=>post(false))}
    <PanelSectionRow><div style={{fontSize:14,lineHeight:1.5}}>
      {t("В игре без зарядки снимите несколько показаний расхода. Это полная мощность устройства, а не лимит TDP.")}
      <p style={{color:"#70e7c7"}}>{t(reading)}</p>
    </div></PanelSectionRow>
    {action(t("Измерить расход"),measure)}
    <PanelSectionRow><p style={{fontSize:14}}>{t("Deck Verified Games принимает публичные отчёты через GitHub. Проверьте название, App ID {id}, версию Deck и параметры перед отправкой. Вход и публикация идут напрямую.").replace("{id}",s.id)}</p></PanelSectionRow>
    {action(t("Отчёт через GitHub")+" ↗",()=>open(reportForm(s.id,s.game,s.model)))}
    <PanelSectionRow><p style={{fontSize:14}}>{t("Войдите через Steam на ShareDeck. Затем откройте форму и внесите модель, расход, FPS, TDP и графику вручную. После публикации обновите список.")}</p></PanelSectionRow>
    {action(t("Войти на ShareDeck")+" ↗",()=>open("https://sharedeck.games/"))}
    {action(t("Отчёт в ShareDeck")+" ↗",()=>open("https://sharedeck.games/apps/"+s.id+"/reports/new"))}
  </PanelSection></>;
  if(selected) return <>{head}<PanelSection title={selected.source}>
    {action("‹ "+t("К профилям"),()=>select(undefined))}
    <PanelSectionRow><div style={{fontSize:14,overflowWrap:"anywhere",lineHeight:1.5}}>
      {badge(selected.model)} · {t(selected.title)}
      <p>{t(selected.battery) || "—"} · TDP {power(selected.tdp)} · {selected.fpsLabel || (selected.fps || "—")+" FPS"}</p>
      {Object.entries(selected.details).map(([k,v])=>v==null||v===""?null:
        <Focusable tabIndex={0} key={k} style={{padding:"6px 0",borderTop:"1px solid #ffffff22",whiteSpace:"pre-wrap"}}>
          <div style={{color:"#a3b9cc",fontSize:12}}>{t(k)}</div>
          {typeof v==="boolean"?(v?t("Вкл"):t("Выкл")):t(String(v))}
        </Focusable>)}
      {selected.battery.startsWith("≈") && <p>{t("≈ Оценка по расходу и номинальной ёмкости батареи.")}</p>}
    </div></PanelSectionRow>
    {action(t("Открыть источник")+" ↗",()=>open(selected.url))}
    {action(t("К списку"),()=>select(undefined))}
  </PanelSection></>;
  if(!s.checked && !s.busy) return <>{head}<PanelSection title={t("Поиск")}>
    <PanelSectionRow><p style={{fontSize:14}}>{s.enabled.length?
      t("При поиске ваш IP и App ID увидят")+" "+s.enabled.join(", ")+(s.mode!==2?" · Jina":""):
      t("Включите источник в настройках.")}</p></PanelSectionRow>
    {!!s.enabled.length && action(t("Найти настройки"),()=>void lookup(s.id,s.game,true))}
    {action("+ "+t("Мой отчёт"),()=>post(true))}
  </PanelSection></>;
  return <>{head}<PanelSection title={s.busy?t("Ищем настройки…"):t("Профили")+" · "+rows.length}>
    {!!s.errors.length && <PanelSectionRow>{t("Ошибка загрузки. Подробности в разделе «Сеть».")}</PanelSectionRow>}
    {!s.busy && !rows.length && !s.errors.length && <PanelSectionRow>{t("Пока нет настроек. Добавьте первый отчёт!")}</PanelSectionRow>}
    {!!rows.length && action(t("Порядок")+" · "+t(sorts[sort]),()=>{change((sort+1)%sorts.length);more(10)})}
    {!s.busy && action("+ "+t("Мой отчёт"),()=>post(true))}
    {rows.slice(0,limit).map((r,i)=>action(
      <div style={{textAlign:"left",fontSize:13,lineHeight:1.6,whiteSpace:"normal"}}>
        <div style={{display:"flex",justifyContent:"space-between",flexWrap:"wrap"}}>{badge(r.model)}<span>{r.source}</span></div>
        <div style={{fontSize:16,fontWeight:700}}>{r.fpsLabel || (r.fps || "—")+" FPS"} · {t(r.battery) || "—"}</div>
        <div>TDP · {power(r.tdp)}</div>
        <div style={{fontSize:12,opacity:.8,overflow:"hidden",whiteSpace:"nowrap",textOverflow:"ellipsis"}}>{t(r.title)}</div>
      </div>,()=>select(r),String(i)))}
    {rows.length>limit && action(t("Ещё профили"),()=>more(limit+10))}
    {!s.busy && action(t("Обновить"),()=>void lookup(s.id,s.game,true))}
  </PanelSection></>;
}
export default definePlugin(()=>{
  void steamLanguage().then(detected=>update({detected}));
  void device().then(model=>update({model})).catch(()=>{});
  const timer = setInterval(poll,1500);
  return {name:"DeckTune",titleView:<>DeckTune</>,icon:<FaSlidersH/>,content:<Content/>,
    onDismount(){clearInterval(timer);updateRequest?.abort();updateRequest=undefined;active?.abort();sequence++;listeners.clear();}
  };
});


