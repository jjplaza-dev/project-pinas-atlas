import def from "@/data/default.json";
export type Rec={id:string;name:string;value:number|null;display:string;category?:string|null;details?:Record<string,string>};
export type Dataset={title:string;description:string;year:number|string|null;unit:string;source:string;sourceUrl:string|null;type:"sequential"|"categorical";colors:{low?:string;high?:string;categories?:Record<string,string>};records:Rec[]};
export const DEFAULT=def as unknown as Dataset;
export const BASE=DEFAULT.records.map(r=>({id:r.id,name:r.name}));
export const NA="#C7CFD1";
const PAL=["#1F6F8B","#E8A200","#B5483A","#5B8C5A","#7A5C9E","#D1678B","#3F4A5A","#8C7B3A"];
const hex=(h:string)=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
const mix=(a:string,b:string,t:number)=>{const A=hex(a),B=hex(b);return "#"+A.map((x,i)=>Math.round(x+(B[i]-x)*t).toString(16).padStart(2,"0")).join("")};
export const range=(d:Dataset)=>{const v=d.records.map(r=>r.value).filter((x):x is number=>x!=null);return{min:Math.min(...v),max:Math.max(...v)}};
export function colorFor(d:Dataset,id:string){
  const r=d.records.find(x=>x.id===id); if(!r)return NA;
  if(d.type==="categorical")return (r.category&&d.colors.categories?.[r.category])||NA;
  if(r.value==null)return NA;
  const{min,max}=range(d);return mix(d.colors.low||"#E3EEF1",d.colors.high||"#0B3C5D",max===min?1:(r.value-min)/(max-min));
}
/** Validates n8n output against the SVG's province list. Missing provinces become "Unavailable" — never invented. */
export function normalize(raw:any):Dataset{
  if(!raw||!raw.title||!["sequential","categorical"].includes(raw.type)||!Array.isArray(raw.records))throw new Error("The workflow returned data in an unexpected format.");
  const by=new Map<string,any>(raw.records.map((r:any)=>[r.id,r]));const seq=raw.type==="sequential";
  const records:Rec[]=BASE.map(b=>{const r=by.get(b.id);const ok=r&&(seq?typeof r.value==="number"&&isFinite(r.value):typeof r.category==="string"&&r.category);
    return ok?{...b,value:seq?r.value:null,display:String(r.display??(seq?r.value:r.category)),category:r.category??null,details:r.details??{}}:{...b,value:null,display:"Unavailable",category:null,details:{}}});
  if(records.filter(r=>r.display!=="Unavailable").length<10)throw new Error("Reliable provincial data for this request could not be found.");
  let colors=raw.colors||{};
  if(!seq&&!colors.categories){const cats=[...new Set(records.map(r=>r.category).filter(Boolean))] as string[];colors={categories:Object.fromEntries(cats.map((c,i)=>[c,PAL[i%PAL.length]]))}}
  return{title:String(raw.title),description:String(raw.description||""),year:raw.year??null,unit:String(raw.unit||""),source:String(raw.source||"Source not stated"),sourceUrl:raw.sourceUrl||null,type:raw.type,colors,records};
}
