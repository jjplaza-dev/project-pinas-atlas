import def from "../data/default.json";
export type Rec={id:string;name:string;value:number|null;display:string;category?:string|null;details?:Record<string,string>};
export type Dataset={title:string;description:string;year:number|string|null;unit:string;source:string;sourceUrl:string|null;type:"sequential"|"categorical";aggregate?:"sum"|null;colors:{low?:string;high?:string;categories?:Record<string,string>};records:Rec[]};
export const DEFAULT=def as unknown as Dataset;
export const BASE=DEFAULT.records.map(r=>({id:r.id,name:r.name}));
export const REGIONS=["Luzon","Visayas","Mindanao"].map(n=>({n,ids:DEFAULT.records.filter(r=>r.category===n).map(r=>r.id)}));
export const NA="url(#na)";
const PAL=["#1F6F8B","#E8A200","#B5483A","#5B8C5A","#7A5C9E","#D1678B","#3F4A5A","#8C7B3A"];
const hex=(h:string)=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
const mix=(a:string,b:string,t:number)=>{const A=hex(a),B=hex(b);return "#"+A.map((x,i)=>Math.round(x+(B[i]-x)*t).toString(16).padStart(2,"0")).join("")};
/** A province has data when it has a number (0 counts!) or a category. */
export const valid=(d:Dataset,r:Rec)=>d.type==="sequential"?typeof r.value==="number":!!r.category;
export function stats(d:Dataset){
  const v=d.records.filter(r=>valid(d,r));const n=v.length;
  if(d.type==="categorical"){const tally:Record<string,number>={};v.forEach(r=>{tally[r.category!]=(tally[r.category!]||0)+1});return{n,tally,min:0,max:0,median:0,total:null as number|null}}
  const a=v.map(r=>r.value!).sort((x,y)=>x-y);const m=a.length>>1;
  return{n,tally:{} as Record<string,number>,min:a[0],max:a[a.length-1],median:a.length%2?a[m]:(a[m-1]+a[m])/2,total:d.aggregate==="sum"?a.reduce((x,y)=>x+y,0):null};
}
/** Competition ranking: ties share a rank (1,2,2,4). Highest value = 1. */
export function rankOf(d:Dataset,r:Rec){return d.type==="sequential"&&valid(d,r)?1+d.records.filter(o=>valid(d,o)&&o.value!>r.value!).length:null}
export function colorFor(d:Dataset,id:string){
  const r=d.records.find(x=>x.id===id);if(!r||!valid(d,r))return NA;
  if(d.type==="categorical")return d.colors.categories?.[r.category!]||NA;
  const{min,max}=stats(d);return mix(d.colors.low||"#E3EEF1",d.colors.high||"#0B3C5D",max===min?1:(r.value!-min)/(max-min));
}
export const toCSV=(d:Dataset)=>{const q=(x:unknown)=>`"${String(x??"").replace(/"/g,'""')}"`;
  return ["Province,ID,Value,Display,Category,Year,Unit,Source",...d.records.map(r=>[r.name,r.id,r.value??"",r.display,r.category??"",d.year??"",d.unit,d.source].map(q).join(","))].join("\n")};
/** Validates n8n output against the SVG's province list. Missing provinces become "Unavailable" — never invented. */
export function normalize(raw:any):Dataset{
  if(!raw||!raw.title||!["sequential","categorical"].includes(raw.type)||!Array.isArray(raw.records))throw new Error("The workflow returned data in an unexpected format.");
  const by=new Map<string,any>(raw.records.map((r:any)=>[r.id,r]));const seq=raw.type==="sequential";
  const records:Rec[]=BASE.map(b=>{const r=by.get(b.id);const ok=r&&(seq?typeof r.value==="number"&&isFinite(r.value):typeof r.category==="string"&&r.category);
    return ok?{...b,value:seq?r.value:null,display:String(r.display??(seq?r.value:r.category)),category:r.category??null,details:r.details??{}}:{...b,value:null,display:"Unavailable",category:null,details:{}}});
  if(records.filter(r=>r.display!=="Unavailable").length<10)throw new Error("Reliable provincial data for this request could not be found.");
  let colors=raw.colors||{};
  if(!seq&&!colors.categories){const cats=[...new Set(records.map(r=>r.category).filter(Boolean))] as string[];colors={categories:Object.fromEntries(cats.map((c,i)=>[c,PAL[i%PAL.length]]))}}
  return{title:String(raw.title),description:String(raw.description||""),year:raw.year??null,unit:String(raw.unit||""),source:String(raw.source||"Source not stated"),sourceUrl:raw.sourceUrl||null,type:raw.type,aggregate:raw.aggregate==="sum"?"sum":null,colors,records};
}
