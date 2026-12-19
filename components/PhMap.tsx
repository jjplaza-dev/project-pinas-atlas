"use client";
import {forwardRef,useCallback,useEffect,useImperativeHandle,useRef,useState} from "react";
import gsap from "gsap";
import {Dataset,colorFor,NA} from "@/lib/dataset";
export type MapApi={zoom:(f:number)=>void;reset:()=>void;fit:(ids:string[])=>void};
const W=702.39,H=1209.44,MIN=1,MAX=10,LABEL_K=2.2,GRAY="#C7CFD1";
const PhMap=forwardRef<MapApi,{data:Dataset;selected:string|null;onSelect:(id:string|null)=>void;dark:boolean}>(function PhMap({data,selected,onSelect,dark},ref){
  const svg=useRef<SVGSVGElement>(null),g=useRef<SVGGElement>(null),wrap=useRef<HTMLDivElement>(null),v=useRef({k:1,x:0,y:0}),ptr=useRef(new Map<number,{x:number;y:number}>()),moved=useRef(0),selRef=useRef(selected);
  const [ready,setReady]=useState(false),[tip,setTip]=useState<{x:number;y:number;id:string}|null>(null);selRef.current=selected;
  const pt=useCallback((x:number,y:number)=>{const s=svg.current!,p=s.createSVGPoint();p.x=x;p.y=y;return p.matrixTransform(s.getScreenCTM()!.inverse())},[]);
  // Labels: constant ~10px on screen, biggest provinces win, overlapping/off-screen ones hidden.
  const labels=useCallback(()=>{const gg=g.current,s=svg.current;if(!gg||!s)return;const k=v.current.k;
    gg.style.setProperty("--fs",String(10/(k*s.getScreenCTM()!.a)));const sr=s.getBoundingClientRect(),keep:DOMRect[]=[];
    [...gg.querySelectorAll<SVGTextElement>(".lbl")].sort((a,b)=>(+(b.dataset.id===selRef.current)-+(a.dataset.id===selRef.current))||(+b.dataset.a!-+a.dataset.a!)).forEach(l=>{
      let ok=false;if(k>=LABEL_K){const r=l.getBoundingClientRect();ok=r.left>=sr.left&&r.right<=sr.right&&r.top>=sr.top&&r.bottom<=sr.bottom&&!keep.some(q=>r.left<q.right+3&&r.right>q.left-3&&r.top<q.bottom+2&&r.bottom>q.top-2);if(ok)keep.push(r)}
      l.style.opacity=ok?"1":"0"})},[]);
  const go=useCallback((k:number,x:number,y:number,d=.35)=>{
    k=Math.min(MAX,Math.max(MIN,k));x=Math.min(0,Math.max(W-W*k,x));y=Math.min(0,Math.max(H-H*k,y));const ch=k!==v.current.k;v.current={k,x,y};
    g.current!.style.setProperty("--sw",String(.6/k));
    if(d===0){gsap.set(g.current,{x,y,scale:k,svgOrigin:"0 0"});if(ch)requestAnimationFrame(labels)}
    else gsap.to(g.current,{x,y,scale:k,svgOrigin:"0 0",duration:d,ease:"power2.out",overwrite:true,onComplete:labels})},[labels]);
  const zoomAt=useCallback((f:number,px=W/2,py=H/2,d=.35)=>{const{k,x,y}=v.current;const nk=Math.min(MAX,Math.max(MIN,k*f));go(nk,px-(px-x)*(nk/k),py-(py-y)*(nk/k),d)},[go]);
  useImperativeHandle(ref,()=>({zoom:f=>zoomAt(f),reset:()=>go(1,0,0,.6),fit:ids=>{
    const bs=ids.map(i=>g.current!.querySelector<SVGGraphicsElement>(`[id="${i}"]`)?.getBBox()).filter(Boolean) as DOMRect[];if(!bs.length)return go(1,0,0,.6);
    const x0=Math.min(...bs.map(b=>b.x)),y0=Math.min(...bs.map(b=>b.y)),x1=Math.max(...bs.map(b=>b.x+b.width)),y1=Math.max(...bs.map(b=>b.y+b.height));
    const k=Math.min(W/(x1-x0),H/(y1-y0))*.8;go(k,W/2-(x0+x1)/2*k,H/2-(y0+y1)/2*k,.7)}}),[go,zoomAt]);
  useEffect(()=>{let live=true;fetch("/philippines.svg").then(r=>r.text()).then(t=>{if(!live||!g.current)return;const gg=g.current;
    gg.innerHTML=t.replace(/<\/?svg[^>]*>/g,"");
    gg.querySelectorAll<SVGPathElement>("path").forEach(p=>{p.style.fill=GRAY;p.setAttribute("tabindex","0");p.setAttribute("role","button");p.setAttribute("aria-label",p.dataset.name||p.id);
      const b=p.getBBox(),el=document.createElementNS("http://www.w3.org/2000/svg","text");el.setAttribute("class","lbl");el.dataset.id=p.id;el.dataset.a=String(b.width*b.height);
      el.setAttribute("x",String(b.x+b.width/2));el.setAttribute("y",String(b.y+b.height/2));el.textContent=p.dataset.name||"";gg.appendChild(el)});
    setReady(true);labels()});const r=()=>labels();addEventListener("resize",r);return()=>{live=false;removeEventListener("resize",r)}},[labels]);
  useEffect(()=>{if(!ready)return;const t=gsap.timeline();g.current!.querySelectorAll<SVGPathElement>("path").forEach(p=>{const c=colorFor(data,p.id);
    if(getComputedStyle(p).fill.startsWith("url"))gsap.set(p,{fill:GRAY});
    if(c===NA)t.set(p,{fill:NA},.7);else t.to(p,{fill:c,duration:.7,ease:"power1.inOut"},0)});return()=>{t.kill()}},[data,ready]);
  useEffect(()=>{if(!ready)return;const gg=g.current!;gg.querySelectorAll("path").forEach(p=>p.classList.toggle("sel",p.id===selected));
    const p=selected&&gg.querySelector(`[id="${selected}"]`);if(p)gg.insertBefore(p,gg.querySelector(".lbl"));labels()},[selected,ready,labels]);
  useEffect(()=>{const s=svg.current!;const w=(e:WheelEvent)=>{e.preventDefault();const p=pt(e.clientX,e.clientY);zoomAt(e.deltaY<0?1.3:1/1.3,p.x,p.y)};
    s.addEventListener("wheel",w,{passive:false});return()=>s.removeEventListener("wheel",w)},[pt,zoomAt]);
  const rec=tip&&data.records.find(r=>r.id===tip.id);const wr=wrap.current?.getBoundingClientRect();
  return <div ref={wrap} className="absolute inset-0 transition-colors" style={{background:dark?"#0F2229":"#F5F8F7",["--stroke" as any]:dark?"#0F2229":"#fff",["--lt" as any]:dark?"#E6EEF0":"#10303A"}}>
    <svg ref={svg} id="pg" viewBox={`0 0 ${W} ${H}`} className="h-full w-full touch-none select-none"
      onPointerDown={e=>{ptr.current.set(e.pointerId,{x:e.clientX,y:e.clientY});moved.current=ptr.current.size>1?99:0}}
      onPointerMove={e=>{const p=ptr.current.get(e.pointerId);
        if(!p){if(e.pointerType==="mouse"){const t=e.target as Element,r=wrap.current!.getBoundingClientRect();setTip(t.tagName==="path"?{x:e.clientX-r.left,y:e.clientY-r.top,id:t.id}:null)}return}
        const c=svg.current!.getScreenCTM()!.a;
        if(ptr.current.size===2){const[a,b]=[...ptr.current.values()],d0=Math.hypot(a.x-b.x,a.y-b.y);ptr.current.set(e.pointerId,{x:e.clientX,y:e.clientY});
          const[a2,b2]=[...ptr.current.values()],m=pt((a2.x+b2.x)/2,(a2.y+b2.y)/2);zoomAt(Math.hypot(a2.x-b2.x,a2.y-b2.y)/d0,m.x,m.y,0);return}
        const dx=e.clientX-p.x,dy=e.clientY-p.y;ptr.current.set(e.pointerId,{x:e.clientX,y:e.clientY});moved.current+=Math.abs(dx)+Math.abs(dy);
        if(moved.current>6){setTip(null);go(v.current.k,v.current.x+dx/c,v.current.y+dy/c,0)}}}
      onPointerUp={e=>{ptr.current.delete(e.pointerId)}} onPointerCancel={e=>{ptr.current.delete(e.pointerId)}} onPointerLeave={e=>{ptr.current.delete(e.pointerId);setTip(null)}}
      onClick={e=>{if(moved.current>6)return;const t=e.target as Element;onSelect(t.tagName==="path"?t.id:null)}}
      onKeyDown={e=>{const t=e.target as Element;if((e.key==="Enter"||e.key===" ")&&t.tagName==="path"){e.preventDefault();onSelect(t.id)}}}>
      <defs><pattern id="na" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="8" height="8" fill="#E3E8E9"/><rect width="3" height="8" fill="#B8C2C5"/></pattern></defs>
      <g ref={g}/>
    </svg>
    {tip&&rec&&<div className="pointer-events-none absolute z-20 rounded-lg bg-[var(--ink)] px-2.5 py-1.5 text-xs text-white shadow-lg" style={{left:Math.min(tip.x+12,(wr?.width||999)-170),top:tip.y+12}}>
      <b>{rec.name}</b><div>{rec.display==="Unavailable"?"No data":rec.display+(data.type==="sequential"&&data.unit?` ${data.unit}`:"")}</div></div>}
  </div>});
export default PhMap;
