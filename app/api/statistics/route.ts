import {NextResponse} from "next/server";
import {BASE,normalize} from "@/lib/dataset";
export async function POST(req:Request){
  const {query}=await req.json().catch(()=>({}));
  if(typeof query!=="string"||query.trim().length<3||query.length>300)return NextResponse.json({error:"Describe a statistic in 3–300 characters."},{status:400});
  const url=process.env.N8N_WEBHOOK_URL;
  if(!url)return NextResponse.json({error:"The data service is not configured (N8N_WEBHOOK_URL)."},{status:500});
  try{
    const r=await fetch(url,{method:"POST",headers:{"Content-Type":"application/json",...(process.env.N8N_AUTH_TOKEN?{Authorization:`Bearer ${process.env.N8N_AUTH_TOKEN}`}:{})},body:JSON.stringify({query:query.trim(),provinces:BASE}),signal:AbortSignal.timeout(120000)});
    const j=await r.json();
    if(!r.ok||j.error)return NextResponse.json({error:j.error||"The data service could not process this request."},{status:502});
    return NextResponse.json(normalize(j));
  }catch(e:any){return NextResponse.json({error:e?.message||"The data service did not respond."},{status:502})}
}
