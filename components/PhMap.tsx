"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import gsap from "gsap";
import {Minus,Plus,Maximize2} from "lucide-react";
import {Dataset,colorFor} from "@/lib/dataset";
const W=702.39,H=1209.44,MIN=1,MAX=8,LABEL_K=3;
export default function PhMap({data,selected,onSelect}:{data:Dataset;selected:string|null;onSelect:(id:string|null)=>void}){
  const svg=useRef<SVGSVGElement>(null),g=useRef<SVGGElement>(null),v=useRef({k:1,x:0,y:0}),drag=useRef({on:false,moved:0});
  const [ready,setReady]=useState(false);
  const go=useCallback((k:number,x:number,y:number,d=.35)=>{
    k=Math.min(MAX,Math.max(MIN,k));x=Math.min(0,Math.max(W-W*k,x));y=Math.min(0,Math.max(H-H*k,y));v.current={k,x,y};
    gsap.to(g.current,{x,y,scale:k,svgOrigin:"0 0",duration:d,ease:"power2.out",overwrite:true});
    gsap.to(g.current!.querySelectorAll(".lbl"),{opacity:k>=LABEL_K?1:0,duration:.2,overwrite:true});
    g.current!.style.setProperty("--sw",String(.6/k));g.current!.style.setProperty("--fs",String(1/k));
  },[]);
  const zoomAt=useCallback((f:number,px=W/2,py=H/2)=>{const{k,x,y}=v.current;const nk=Math.min(MAX,Math.max(MIN,k*f));go(nk,px-(px-x)*(nk/k),py-(py-y)*(nk/k))},[go]);
  // load SVG once, add labels
  useEffect(()=>{let live=true;fetch("/philippines.svg").then(r=>r.text()).then(t=>{if(!live||!g.current)return;
    g.current.innerHTML=t.replace(/<\/?svg[^>]*>/g,"");
    g.current.querySelectorAll("path").forEach(p=>{const b=(p as SVGGraphicsElement).getBBox();const el=document.createElementNS("http://www.w3.org/2000/svg","text");
      el.setAttribute("class","lbl");el.setAttribute("x",String(b.x+b.width/2));el.setAttribute("y",String(b.y+b.height/2));el.textContent=p.getAttribute("data-name");g.current!.appendChild(el)});
    setReady(true)});return()=>{live=false}},[]);
  // colors follow the active dataset
  useEffect(()=>{if(!ready)return;const ps=g.current!.querySelectorAll("path");
    gsap.to(ps,{fill:(_:number,el:Element)=>colorFor(data,el.id),duration:.8,ease:"power1.inOut",stagger:{amount:.5,from:"random"}})},[data,ready]);
  useEffect(()=>{if(!ready)return;g.current!.querySelectorAll("path").forEach(p=>p.classList.toggle("sel",p.id===selected));
    const p=selected&&g.current!.querySelector(`#${selected}`);if(p)g.current!.appendChild(p);
    g.current!.querySelectorAll(".lbl").forEach(l=>g.current!.appendChild(l))},[selected,ready]);
  // wheel zoom (non-passive) + drag pan
  useEffect(()=>{const s=svg.current!;const pt=(e:{clientX:number;clientY:number})=>{const p=s.createSVGPoint();p.x=e.clientX;p.y=e.clientY;return p.matrixTransform(s.getScreenCTM()!.inverse())};
    const wheel=(e:WheelEvent)=>{e.preventDefault();const p=pt(e);zoomAt(e.deltaY<0?1.3:1/1.3,p.x,p.y)};
    s.addEventListener("wheel",wheel,{passive:false});return()=>s.removeEventListener("wheel",wheel)},[zoomAt]);
  return <div className="relative h-full w-full overflow-hidden rounded-2xl bg-[var(--paper)]">
    <svg ref={svg} viewBox={`0 0 ${W} ${H}`} className="h-full w-full touch-none select-none" id="pg"
      onPointerDown={e=>{drag.current={on:true,moved:0};(e.target as Element).releasePointerCapture?.(e.pointerId)}}
      onPointerMove={e=>{if(!drag.current.on)return;const c=svg.current!.getScreenCTM()!.a;drag.current.moved+=Math.abs(e.movementX)+Math.abs(e.movementY);
        if(drag.current.moved>4)go(v.current.k,v.current.x+e.movementX/c,v.current.y+e.movementY/c,0)}}
      onPointerUp={()=>{drag.current.on=false}} onPointerLeave={()=>{drag.current.on=false}}
      onClick={e=>{if(drag.current.moved>4)return;const t=e.target as Element;onSelect(t.tagName==="path"?t.id:null)}}>
      <g ref={g}/>
    </svg>
    <div className="absolute right-3 top-3 flex flex-col gap-1.5">
      {[[Plus,"Zoom in",()=>zoomAt(1.5)],[Minus,"Zoom out",()=>zoomAt(1/1.5)],[Maximize2,"Reset view",()=>go(1,0,0,.6)]].map(([I,l,f]:any)=>
        <button key={l} aria-label={l} title={l} onClick={f} className="grid h-9 w-9 place-items-center rounded-lg bg-white/90 shadow-sm ring-1 ring-black/10 hover:bg-white focus-visible:outline-2 focus-visible:outline-[var(--gold)]"><I size={16}/></button>)}
    </div>
  </div>}
