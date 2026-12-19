"use client";
import {useCallback,useEffect,useMemo,useRef,useState} from "react";
import Link from "next/link";
import gsap from "gsap";
import {Search,Loader2,X,Plus,Minus,RotateCcw,Scan,Maximize,Moon,Sun,Menu,PanelLeft,PanelRight,Map as MapI,Table2,Pin,Copy,Download,ExternalLink,History} from "lucide-react";
import PhMap,{MapApi} from "@/components/PhMap";
import {DEFAULT,Dataset,REGIONS,Rec,colorFor,NA,rankOf,stats,toCSV,valid} from "@/lib/dataset";
const K="ph-stats:dataset",KH="ph-stats:history",KP="ph-stats:pins";
const SUGG=[["Population","Population by province, 2020 census"],["Poverty","Poverty incidence by province, 2021"],["Election results","2022 presidential election winner per province"],["Employment","Unemployment rate by province, latest year"]];
type Hist={q:string;ds:Dataset};
const fmt=(n:number)=>n.toLocaleString(undefined,{maximumFractionDigits:2});
const dl=(n:string,t:string,m:string)=>{const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([t],{type:m}));a.download=n;a.click()};
const sw=(d:Dataset,r:Rec)=>colorFor(d,r.id)===NA?<i className="na-sw h-3.5 w-3.5 rounded"/>:<i className="h-3.5 w-3.5 rounded" style={{background:colorFor(d,r.id)}}/>;
function useDesk(){const[d,s]=useState(false);useEffect(()=>{const m=matchMedia("(min-width:1024px)"),f=()=>s(m.matches);f();m.addEventListener("change",f);return()=>m.removeEventListener("change",f)},[]);return d}
function Sheet({snap,setSnap,peek,children}:{snap:number;setSnap:(n:number)=>void;peek:React.ReactNode;children:React.ReactNode}){
  const el=useRef<HTMLDivElement>(null),o=useRef(0);
  const pos=(s:number)=>{const h=innerHeight;return s===0?h*.88-96:s===1?h*.88-h*.5:0};
  useEffect(()=>{gsap.to(el.current,{y:pos(snap),duration:.35,ease:"power3.out"})},[snap]);
  return <div ref={el} className="fixed inset-x-0 bottom-0 z-40 flex h-[88dvh] flex-col rounded-t-2xl bg-[var(--paper)] shadow-[0_-6px_24px_rgba(0,0,0,.18)]" style={{transform:"translateY(calc(88dvh - 96px))"}}>
    <div className="h-24 shrink-0 cursor-grab touch-none px-4 pt-2" role="slider" aria-label="Details panel height" aria-valuenow={snap} aria-valuemin={0} aria-valuemax={2} tabIndex={0}
      onKeyDown={e=>{if(e.key==="ArrowUp")setSnap(Math.min(2,snap+1));if(e.key==="ArrowDown")setSnap(Math.max(0,snap-1))}}
      onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);o.current=e.clientY-(gsap.getProperty(el.current,"y") as number)}}
      onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))gsap.set(el.current,{y:Math.min(pos(0),Math.max(0,e.clientY-o.current))})}}
      onPointerUp={e=>{const y=gsap.getProperty(el.current,"y") as number;const n=[0,1,2].reduce((a,b)=>Math.abs(pos(b)-y)<Math.abs(pos(a)-y)?b:a);setSnap(n);gsap.to(el.current,{y:pos(n),duration:.3,ease:"power3.out"})}}>
      <div className="mx-auto mb-2 h-1.5 w-10 rounded-full bg-black/20"/>{peek}</div>
    <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-6">{children}</div></div>}
export default function Page(){
  const desk=useDesk(),api=useRef<MapApi>(null),wrap=useRef<HTMLElement>(null),ctl=useRef<AbortController|null>(null);
  const [data,setData]=useState<Dataset>(DEFAULT),[sel,setSel]=useState<string|null>(null),[q,setQ]=useState(""),[busy,setBusy]=useState(false),[msg,setMsg]=useState<{t:string;bad?:boolean}|null>(null);
  const [hist,setHist]=useState<Hist[]>([]),[pins,setPins]=useState<string[]>([]),[view,setView]=useState<"map"|"table">("map"),[sOpen,setSOpen]=useState(false),[menu,setMenu]=useState(false);
  const [L,setL]=useState(true),[R,setR]=useState(true),[snap,setSnap]=useState(0),[dark,setDark]=useState(false),[tq,setTq]=useState(""),[sort,setSort]=useState({key:"name",dir:"asc"});
  useEffect(()=>{try{const s=localStorage.getItem(K);if(s)setData(JSON.parse(s));setHist(JSON.parse(localStorage.getItem(KH)||"[]"));setPins(JSON.parse(localStorage.getItem(KP)||"[]"))}catch{}},[]);
  const save=(k:string,v:unknown)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}};
  const st=useMemo(()=>stats(data),[data]),rec=data.records.find(r=>r.id===sel);
  const pick=(id:string|null,zoom=false)=>{setSel(id);if(id){if(!desk)setSnap(s=>Math.max(s,1));if(zoom)api.current?.fit([id])}else{api.current?.reset();setSnap(0)}};
  useEffect(()=>{document.querySelector(`tr[data-id="${sel}"]`)?.scrollIntoView({block:"nearest"})},[sel,view]);
  async function submit(text:string){
    if(text.trim().length<3||busy)return;setBusy(true);setMsg(null);ctl.current=new AbortController();
    try{const r=await fetch("/api/statistics",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({query:text}),signal:ctl.current.signal});const j=await r.json();if(!r.ok)throw new Error(j.error);
      setData(j);save(K,j);const h=[{q:text,ds:j},...hist.filter(x=>x.ds.title!==j.title)].slice(0,8);setHist(h);save(KH,h);setSel(null);api.current?.reset();setSnap(0);setSOpen(false);
      setMsg({t:`${j.title}${j.year?` (${j.year})`:""} · ${j.source}`})}
    catch(e:any){if(e.name!=="AbortError")setMsg({t:e.message||"Something went wrong. Try rephrasing your request.",bad:true})}finally{setBusy(false)}}
  const rows=useMemo(()=>{const d=sort.dir==="asc"?1:-1;return data.records.map(x=>({...x,ok:valid(data,x),rank:rankOf(data,x)})).filter(x=>x.name.toLowerCase().includes(tq.toLowerCase()))
    .sort((a,b)=>a.ok!==b.ok?(a.ok?-1:1):d*(sort.key==="name"?a.name.localeCompare(b.name):data.type==="sequential"?a.value!-b.value!:(a.category||"").localeCompare(b.category||"")))},[data,tq,sort]);
  const suggestions=SUGG.filter(([l,p])=>!q||(l+p).toLowerCase().includes(q.toLowerCase()));
  const btn="grid h-9 w-9 place-items-center rounded-lg bg-white/95 text-[var(--ink)] shadow ring-1 ring-black/10 hover:bg-white focus-visible:outline-2 focus-visible:outline-[var(--gold)]";
  const search=<div className="flex flex-col gap-3 text-sm">
    <form onSubmit={e=>{e.preventDefault();submit(q)}}><label htmlFor="q" className="mb-1.5 block font-medium">What do you want to see across the provinces?</label>
      <div className="flex gap-1.5"><div className="relative flex-1"><input id="q" value={q} onChange={e=>setQ(e.target.value)} maxLength={300} placeholder="e.g. Poverty incidence by province, 2021" className="w-full rounded-lg bg-white py-2 pl-3 pr-8 outline-none ring-1 ring-black/15 focus-visible:ring-2 focus-visible:ring-[var(--gold)]"/>
        {q&&<button type="button" aria-label="Clear search" onClick={()=>setQ("")} className="absolute right-2 top-2.5"><X size={15}/></button>}</div>
        {busy?<button type="button" onClick={()=>ctl.current?.abort()} className="rounded-lg bg-red-700 px-3 text-white">Cancel</button>:<button aria-label="Show on map" className="grid w-10 place-items-center rounded-lg bg-[var(--gold)]"><Search size={17}/></button>}</div></form>
    {busy&&<p role="status" className="flex items-center gap-2 text-xs"><Loader2 size={14} className="animate-spin"/>Looking for official figures… the current map stays until this finishes.</p>}
    {msg&&<p role={msg.bad?"alert":"status"} className={`rounded-lg p-2.5 text-xs ${msg.bad?"bg-red-50 text-red-800":"bg-emerald-50 text-emerald-900"}`}>{msg.bad?msg.t:<><b>Map updated:</b> {msg.t}</>}</p>}
    <div className="flex flex-wrap gap-1.5">{suggestions.map(([l,p])=><button key={l} title={p} onClick={()=>{setQ(p);submit(p)}} className="rounded-full bg-[var(--ink)]/10 px-2.5 py-1 text-xs hover:bg-[var(--ink)]/20">{l}</button>)}</div>
    {hist.length>0&&<div><p className="mb-1 flex items-center gap-1 text-xs font-medium"><History size={13}/>Recent</p><ul className="space-y-1">{hist.map(h=><li key={h.q}><button className="w-full truncate rounded-md px-2 py-1 text-left text-xs hover:bg-black/5" onClick={()=>{setData(h.ds);save(K,h.ds);setSel(null);api.current?.reset();setSOpen(false)}}>{h.ds.title}{h.ds.year?` · ${h.ds.year}`:""}</button></li>)}</ul></div>}
  </div>;
  const val=(r:Rec)=>r.display==="Unavailable"||!valid(data,r)?<span className="italic text-black/50">No data</span>:<>{r.display}{data.type==="sequential"&&data.unit&&<span className="ml-1 text-xs text-black/60">{data.unit}</span>}</>;
  const inspector=<div className="flex flex-col gap-3 text-sm">
    {rec?<section aria-live="polite" className="rounded-xl bg-white p-3 ring-1 ring-black/10"><div className="flex items-start justify-between"><h2 className="text-lg font-semibold">{rec.name}</h2><button aria-label="Deselect province" onClick={()=>pick(null)}><X size={16}/></button></div>
      <p className="mt-1 flex items-center gap-2 text-2xl font-semibold">{sw(data,rec)}{val(rec)}</p>
      {data.type==="sequential"&&valid(data,rec)&&<p className="text-xs text-black/60">Rank {rankOf(data,rec)} of {st.n}</p>}
      {data.type==="categorical"&&rec.category&&<p className="text-xs text-black/60">Category: {rec.category}</p>}
      {Object.entries(rec.details||{}).map(([k,v])=><p key={k} className="mt-1"><span className="text-black/60">{k}: </span>{v}</p>)}
      {!valid(data,rec)&&<p className="mt-1 text-xs text-black/60">No reliable published figure was found for this province.</p>}
      <div className="mt-2 flex gap-2"><button className={btn} aria-label={pins.includes(rec.id)?"Unpin":"Pin province"} onClick={()=>{const p=pins.includes(rec.id)?pins.filter(x=>x!==rec.id):[...pins,rec.id];setPins(p);save(KP,p)}}><Pin size={15} fill={pins.includes(rec.id)?"currentColor":"none"}/></button>
        <button className={btn} aria-label="Copy summary" onClick={()=>navigator.clipboard?.writeText(`${rec.name}: ${rec.display}${data.unit?` ${data.unit}`:""} — ${data.title}${data.year?` (${data.year})`:""}. Source: ${data.source}`)}><Copy size={15}/></button></div></section>
      :<p className="rounded-xl bg-white p-3 text-black/70 ring-1 ring-black/10">Select a province to see its value, rank and details.</p>}
    {pins.length>0&&<div className="flex flex-wrap items-center gap-1.5"><Pin size={13}/>{pins.map(id=><button key={id} onClick={()=>pick(id,true)} className="rounded-full bg-[var(--ink)]/10 px-2 py-0.5 text-xs">{data.records.find(r=>r.id===id)?.name}</button>)}</div>}
    <section className="rounded-xl bg-white p-3 ring-1 ring-black/10"><h2 className="font-semibold leading-tight">{data.title}</h2><p className="mt-1 text-xs text-black/70">{data.description}</p>
      <p className="mt-1 text-xs text-black/60">{[data.year,data.unit].filter(Boolean).join(" · ")}</p>
      {data.type==="sequential"?<dl className="mt-2 grid grid-cols-3 gap-2 text-xs">{[["Highest",st.max],["Median",st.median],["Lowest",st.min]].map(([l,n])=><div key={l as string}><dt className="text-black/60">{l}</dt><dd className="font-semibold">{fmt(n as number)}</dd></div>)}{st.total!=null&&<div className="col-span-3"><dt className="text-black/60">National total (sum of provinces)</dt><dd className="font-semibold">{fmt(st.total)}</dd></div>}</dl>
        :<ul className="mt-2 text-xs">{Object.entries(st.tally).sort((a,b)=>b[1]-a[1]).map(([k,n])=><li key={k}>{k}: <b>{n}</b> provinces</li>)}</ul>}
      <div className="mt-3"><div className="flex justify-between text-xs"><span>Data available</span><span>{st.n} of {data.records.length} provinces</span></div><div className="mt-1 h-1.5 rounded-full bg-black/10"><div className="h-full rounded-full bg-[var(--ink)]" style={{width:`${st.n/data.records.length*100}%`}}/></div></div>
      <p className="mt-3 border-t border-black/10 pt-2 text-xs text-black/60">Source: {data.sourceUrl?<a className="underline" href={data.sourceUrl} target="_blank" rel="noreferrer">{data.source}<ExternalLink size={11} className="ml-1 inline"/></a>:data.source}</p>
      <div className="mt-2 flex gap-2 text-xs"><button className="flex items-center gap-1 underline" onClick={()=>dl("dataset.csv",toCSV(data),"text/csv")}><Download size={12}/>CSV</button><button className="flex items-center gap-1 underline" onClick={()=>dl("dataset.json",JSON.stringify(data,null,1),"application/json")}><Download size={12}/>JSON</button></div></section></div>;
  const legend=<div className="absolute bottom-[108px] left-2 z-10 max-w-[70%] rounded-xl bg-white/95 p-2.5 text-xs shadow ring-1 ring-black/10 lg:bottom-3">
    {data.type==="sequential"?<div className="w-44"><div className="h-2.5 rounded-full" style={{background:`linear-gradient(90deg,${data.colors.low||"#E3EEF1"},${data.colors.high||"#0B3C5D"})`}}/><div className="mt-1 flex justify-between"><span>{fmt(st.min)}</span><span>{data.unit}</span><span>{fmt(st.max)}</span></div></div>
      :<ul className="space-y-0.5">{Object.entries(data.colors.categories||{}).map(([k,c])=><li key={k} className="flex items-center gap-1.5"><i className="h-3 w-3 rounded-sm" style={{background:c}}/>{k}<span className="text-black/50">{st.tally[k]||0}</span></li>)}</ul>}
    <p className="mt-1.5 flex items-center gap-1.5"><i className="na-sw h-3 w-3 rounded-sm"/>No data</p></div>;
  const table=<div className="absolute inset-0 z-20 flex flex-col bg-[var(--paper)] p-3 pb-28 lg:pb-3"><input aria-label="Search provinces" value={tq} onChange={e=>setTq(e.target.value)} placeholder="Search provinces" className="mb-2 rounded-lg bg-white px-3 py-2 text-sm ring-1 ring-black/15"/>
    <div className="min-h-0 flex-1 overflow-auto rounded-xl bg-white ring-1 ring-black/10"><table className="w-full text-sm"><thead className="sticky top-0 bg-white text-left text-xs"><tr><th className="p-2 w-12">Rank</th>
      {[["name","Province"],["value",data.type==="sequential"?"Value":"Category"]].map(([k,l])=><th key={k} className="p-2"><button onClick={()=>setSort(s=>({key:k,dir:s.key===k&&s.dir==="asc"?"desc":"asc"}))}>{l}{sort.key===k?(sort.dir==="asc"?" ▲":" ▼"):""}</button></th>)}</tr></thead>
      <tbody>{rows.map(r=><tr key={r.id} data-id={r.id} onClick={()=>pick(r.id,true)} className={`cursor-pointer border-t border-black/5 hover:bg-black/5 ${r.id===sel?"bg-[var(--gold)]/25":""}`}><td className="p-2 text-black/60">{r.rank??"–"}</td><td className="p-2"><span className="flex items-center gap-2">{sw(data,r)}{r.name}</span></td><td className="p-2">{r.ok?val(r):<span className="italic text-black/50">No data</span>}</td></tr>)}</tbody></table></div></div>;
  return <div className="flex h-dvh flex-col overflow-hidden">
    <header className="relative z-50 flex h-12 shrink-0 items-center gap-2 bg-[var(--ink)] px-3 text-white">
      {desk&&<button aria-label="Toggle search panel" onClick={()=>setL(!L)}><PanelLeft size={18}/></button>}
      <b className="text-sm">Pilipinas Stats</b><span className="min-w-0 flex-1 truncate text-sm text-white/70">{data.title}</span>
      <div className="flex rounded-lg bg-white/10 p-0.5" role="group" aria-label="View">{([["map",MapI],["table",Table2]] as const).map(([v,I])=><button key={v} aria-pressed={view===v} aria-label={v} onClick={()=>setView(v)} className={`rounded-md px-2 py-1 ${view===v?"bg-white text-[var(--ink)]":""}`}><I size={15}/></button>)}</div>
      {!desk&&<button aria-label="Search" onClick={()=>setSOpen(!sOpen)}><Search size={18}/></button>}
      {desk&&<button aria-label="Toggle details panel" onClick={()=>setR(!R)}><PanelRight size={18}/></button>}
      <button aria-label="Menu" onClick={()=>setMenu(!menu)}><Menu size={18}/></button>
      {menu&&<div className="absolute right-2 top-11 w-44 rounded-xl bg-white p-1 text-sm text-[var(--ink)] shadow-lg">{[["About",null],["Download CSV",()=>dl("dataset.csv",toCSV(data),"text/csv")],["Download JSON",()=>dl("dataset.json",JSON.stringify(data,null,1),"application/json")]].map(([l,f]:any)=>f?<button key={l} onClick={()=>{f();setMenu(false)}} className="block w-full rounded-lg px-3 py-2 text-left hover:bg-black/5">{l}</button>:<Link key={l} href="/about" className="block rounded-lg px-3 py-2 hover:bg-black/5">{l}</Link>)}</div>}
    </header>
    <div className="flex min-h-0 flex-1">
      {desk&&L&&<aside className="w-[300px] shrink-0 overflow-y-auto bg-[var(--paper)] p-4">{search}</aside>}
      <main ref={wrap} className="relative min-w-0 flex-1 overflow-hidden">
        <PhMap ref={api} data={data} selected={sel} onSelect={id=>pick(id)} dark={dark}/>
        <div className="absolute left-2 top-2 z-10 flex gap-1.5">{REGIONS.map(r=><button key={r.n} onClick={()=>api.current?.fit(r.ids)} className="rounded-full bg-white/95 px-3 py-1 text-xs shadow ring-1 ring-black/10">{r.n}</button>)}</div>
        <div className="absolute right-2 top-2 z-10 flex flex-col gap-1.5">{([[Plus,"Zoom in",()=>api.current?.zoom(1.5)],[Minus,"Zoom out",()=>api.current?.zoom(1/1.5)],[RotateCcw,"Reset to national view",()=>api.current?.reset()],[Scan,"Fit selected province",()=>api.current?.fit(sel?[sel]:[])],[Maximize,"Fullscreen",()=>document.fullscreenElement?document.exitFullscreen():wrap.current?.requestFullscreen()],[dark?Sun:Moon,"Toggle map theme",()=>setDark(!dark)]] as any[]).map(([I,l,f])=><button key={l} aria-label={l} title={l} onClick={f} className={btn}><I size={16}/></button>)}</div>
        {legend}{view==="table"&&table}
        {!desk&&sOpen&&<div className="absolute inset-x-2 top-2 z-30 rounded-2xl bg-[var(--paper)] p-3 shadow-xl">{search}</div>}
      </main>
      {desk&&R&&<aside className="w-[340px] shrink-0 overflow-y-auto bg-[var(--paper)] p-4">{inspector}</aside>}
    </div>
    {!desk&&<Sheet snap={snap} setSnap={setSnap} peek={<div className="flex items-center gap-2 text-sm">{rec?<><b className="flex-1 truncate">{rec.name}</b><span>{rec.display}</span></>:<span className="truncate text-black/70">{data.title} · {st.n}/{data.records.length} provinces</span>}</div>}>{inspector}</Sheet>}
  </div>}
