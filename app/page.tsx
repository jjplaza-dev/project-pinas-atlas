"use client";
import {useEffect,useRef,useState} from "react";
import gsap from "gsap";
import {Search,Loader2,X,ExternalLink} from "lucide-react";
import PhMap from "@/components/PhMap";
import {DEFAULT,Dataset,range,colorFor} from "@/lib/dataset";
const KEY="ph-stats:dataset",EX=["Poverty incidence by province, 2021","Population by province, 2020 census","2022 presidential election winner per province"];
export default function Page(){
  const [data,setData]=useState<Dataset>(DEFAULT),[sel,setSel]=useState<string|null>(null),[q,setQ]=useState(""),[busy,setBusy]=useState(false),[err,setErr]=useState(""),[ok,setOk]=useState(false);
  const panel=useRef<HTMLDivElement>(null),bar=useRef<HTMLDivElement>(null),title=useRef<HTMLDivElement>(null);
  useEffect(()=>{try{const s=localStorage.getItem(KEY);if(s)setData(JSON.parse(s))}catch{}},[]);
  useEffect(()=>{if(panel.current)gsap.fromTo(panel.current,{y:12,opacity:0},{y:0,opacity:1,duration:.3,ease:"power2.out"})},[sel]);
  useEffect(()=>{if(bar.current){busy?gsap.fromTo(bar.current,{xPercent:-100},{xPercent:100,duration:1.1,repeat:-1,ease:"none"}):gsap.killTweensOf(bar.current)}},[busy]);
  useEffect(()=>{if(title.current)gsap.fromTo(title.current,{opacity:0,x:-10},{opacity:1,x:0,duration:.4})},[data]);
  async function submit(text:string){
    if(text.trim().length<3||busy)return;setBusy(true);setErr("");setOk(false);
    try{const r=await fetch("/api/statistic",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({query:text})});const j=await r.json();
      if(!r.ok)throw new Error(j.error);setData(j);setSel(null);try{localStorage.setItem(KEY,JSON.stringify(j))}catch{};setOk(true);setTimeout(()=>setOk(false),2500)}
    catch(e:any){setErr(e.message||"Something went wrong. Try rephrasing your request.")}finally{setBusy(false)}}
  const rec=data.records.find(r=>r.id===sel);const{min,max}=data.type==="sequential"?range(data):{min:0,max:0};
  const fmt=(n:number)=>n.toLocaleString(undefined,{maximumFractionDigits:2});
  return <main className="mx-auto grid min-h-screen max-w-7xl gap-4 p-3 lg:h-screen lg:grid-cols-[1fr_380px] lg:p-5">
    <section className="h-[62vh] lg:h-full"><PhMap data={data} selected={sel} onSelect={setSel}/></section>
    <aside className="flex flex-col gap-4 overflow-y-auto lg:pr-1">
      <form onSubmit={e=>{e.preventDefault();submit(q)}} className="relative overflow-hidden rounded-2xl bg-[var(--ink)] p-3">
        <label htmlFor="q" className="mb-2 block text-sm text-white/80">What do you want to see across the provinces?</label>
        <div className="flex gap-2"><input id="q" value={q} onChange={e=>setQ(e.target.value)} disabled={busy} maxLength={300} placeholder={EX[0]} className="min-w-0 flex-1 rounded-lg bg-white px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-[var(--gold)]"/>
          <button disabled={busy} className="grid w-11 place-items-center rounded-lg bg-[var(--gold)] text-[var(--ink)] disabled:opacity-60" aria-label="Show on map">{busy?<Loader2 className="animate-spin" size={18}/>:<Search size={18}/>}</button></div>
        <div className="mt-2 flex flex-wrap gap-1.5">{EX.map(x=><button type="button" key={x} onClick={()=>{setQ(x);submit(x)}} className="rounded-full bg-white/10 px-2.5 py-1 text-xs text-white/90 hover:bg-white/20">{x}</button>)}</div>
        {busy&&<div className="absolute inset-x-0 bottom-0 h-1 overflow-hidden"><div ref={bar} className="h-full w-1/2 bg-[var(--gold)]"/></div>}
      </form>
      {err&&<p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800 ring-1 ring-red-200">{err}</p>}
      {ok&&<p role="status" className="rounded-xl bg-emerald-50 p-2 text-sm text-emerald-800">Map updated.</p>}
      <div ref={title} className="rounded-2xl bg-[var(--paper)] p-4">
        <h1 className="text-xl font-semibold leading-tight">{data.title}</h1>
        <p className="mt-1 text-sm text-[var(--ink)]/70">{data.description}</p>
        <p className="mt-2 text-xs text-[var(--ink)]/60">{[data.year,data.unit].filter(Boolean).join(" · ")}</p>
        <div className="mt-3">{data.type==="sequential"
          ?<><div className="h-3 rounded-full" style={{background:`linear-gradient(90deg,${data.colors.low||"#E3EEF1"},${data.colors.high||"#0B3C5D"})`}}/><div className="mt-1 flex justify-between text-xs"><span>{fmt(min)}</span><span>{fmt(max)}</span></div></>
          :<ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">{Object.entries(data.colors.categories||{}).map(([k,c])=><li key={k} className="flex items-center gap-1.5"><i className="h-3 w-3 rounded-sm" style={{background:c}}/>{k}</li>)}</ul>}
          <p className="mt-2 flex items-center gap-1.5 text-xs text-[var(--ink)]/60"><i className="h-3 w-3 rounded-sm bg-[#C7CFD1]"/>Unavailable</p></div>
      </div>
      <div ref={panel} key={sel||"none"} className="rounded-2xl bg-[var(--paper)] p-4">
        {rec?<><div className="flex items-start justify-between"><h2 className="text-lg font-semibold">{rec.name}</h2><button aria-label="Clear selection" onClick={()=>setSel(null)}><X size={16}/></button></div>
          <p className="mt-1 flex items-center gap-2 text-2xl font-semibold"><i className="h-4 w-4 rounded" style={{background:colorFor(data,rec.id)}}/>{rec.display}{data.type==="sequential"&&rec.value!=null&&data.unit&&<span className="text-sm font-normal text-[var(--ink)]/60">{data.unit}</span>}</p>
          {Object.entries(rec.details||{}).map(([k,v])=><p key={k} className="mt-1 text-sm"><span className="text-[var(--ink)]/60">{k}: </span>{v}</p>)}
          {rec.display==="Unavailable"&&<p className="mt-1 text-sm text-[var(--ink)]/60">No reliable figure was found for this province.</p>}</>
          :<p className="text-sm text-[var(--ink)]/70">Select a province on the map to see its value. Zoom in to see names.</p>}
        <p className="mt-3 border-t border-black/10 pt-2 text-xs text-[var(--ink)]/60">Source: {data.sourceUrl?<a className="underline" href={data.sourceUrl} target="_blank" rel="noreferrer">{data.source}<ExternalLink className="ml-1 inline" size={11}/></a>:data.source}</p>
      </div>
    </aside></main>}
