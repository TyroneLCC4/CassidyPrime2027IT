import * as commercial from "./ai-commercial.mjs";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { getStore } from "@netlify/blobs";
// Pilot allowance policy; passes expire at the end of the UTC calendar month.
export const plans=Object.freeze({payg:{name:"Pay as you use IT",limit:0},session:{name:"AI troubleshooting pass",limit:15},standalone:{name:"AI support subscription",limit:100},essential:{name:"Essential IT",limit:150},professional:{name:"Professional IT",limit:400},managed:{name:"Managed IT",limit:1000}});
export const freeLimit=5;
const hash=v=>createHash("sha256").update(v).digest("hex");
const models={"gpt-6-luna":[0.1,0.5],"gpt-6.1-terra":[1,5],"gpt-6.2-sol":[2,10],"gpt-6.3-astra":[8,40]};
const int=(v,d,min,max)=>{if(v==null||v==="")return d;const n=Number(v);if(!Number.isSafeInteger(n)||n<min||n>max)throw Error("Invalid AI meter configuration");return n};
export function policy(){
 const model=process.env.OPENAI_MODEL||"gpt-6.1-terra";
 if(!Object.hasOwn(models,model))throw Error("Unpriced AI model");
 return {model,monthly:int(process.env.AI_MONTHLY_REQUEST_CAP,1000,1,100000),daily:int(process.env.AI_DAILY_REQUEST_CAP,100,1,10000),budget:int(process.env.AI_MONTHLY_BUDGET_CENTS,2000,1,1000000)*10000};
}
export function enabled(){return process.env.AI_METERING_ENABLED==="true"}
export function estimatedMicros(model,payload){
 const rate=models[model];if(!rate)throw Error("Unpriced AI model");
 // Conservative input bytes + framing margin and maximum output; not an exact invoice.
 return Math.ceil((Buffer.byteLength(JSON.stringify(payload),"utf8")+4096)*rate[0]+700*rate[1]);
}
export function storeFor(req){
 const host=new URL(req.url).hostname;
 return getStore({name:process.env.CONTEXT==="production"||host==="cassidyprimeit.co.za"||host==="www.cassidyprimeit.co.za"||host==="cassidyprimeit.netlify.app"?"ai-access-production-v1":"ai-access-preview-v1",consistency:"strong"});
}
const day=now=>now.toISOString().slice(0,10),month=now=>day(now).slice(0,7);
const digestIP=(req,now)=>{const value="cpit-ai:"+day(now)+":"+(req.headers.get("x-nf-client-connection-ip")||"unknown");return process.env.SESSION_SECRET?createHmac("sha256",process.env.SESSION_SECRET).update(value).digest("hex"):hash(value)};
export function originOK(req){return req.headers.get("origin")===new URL(req.url).origin}
const read=(store,key)=>store.get(key,{type:"json",consistency:"strong"});
export async function access(store,req,now=new Date()){
 const token=(req.headers.get("cookie")||"").match(/(?:^|;\s*)cpt_ai_access=([^;]+)/)?.[1];
 const network=digestIP(req,now);
 if(!token)return {key:"free:"+network,network,name:"Free AI support",limit:freeLimit};
 if(token.startsWith("co.")){const a=await commercial.authenticate(store,token,plans,now);return a?{...a,network}:null}
 const a=await validateToken(store,token,now);
 return a?{key:"pass:"+a.id,network,name:plans[a.plan].name,limit:plans[a.plan].limit,pass:a}:null;
}
export async function validateToken(store,token,now=new Date()){
 const m=/^([a-f0-9]{24})\.([a-f0-9]{64})$/.exec(String(token||""));if(!m)return null;
 const a=await read(store,"pass/"+m[1]);
 if(!a||a.revoked||!Object.hasOwn(plans,a.plan)||!(Date.parse(a.expires)>now.getTime())||!/^([a-f0-9]{64})$/.test(a.digest||""))return null;
 return timingSafeEqual(Buffer.from(a.digest,"hex"),Buffer.from(hash(m[2]),"hex"))?a:null;
}
export const sessionCookie=(token,clear=false)=>"cpt_ai_access="+(clear?"":token)+"; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age="+(clear?0:2678400);
export async function issue(store,plan,now=new Date()){
 if(!Object.hasOwn(plans,plan)||plan==="payg")return null;
 const id=randomBytes(12).toString("hex"),secret=randomBytes(32).toString("hex");
 const a={id,plan,digest:hash(secret),created:now.toISOString(),expires:new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()+1,1)).toISOString(),revoked:false};
 const r=await store.set("pass/"+id,JSON.stringify(a),{onlyIfNew:true});
 if(r?.modified!==true)throw Error("Safe access storage not available");
 return {id,plan,expires:a.expires,token:id+"."+secret};
}
export async function revoke(store,id){
 if(!/^[a-f0-9]{24}$/.test(id))return false;
 const r=await store.getWithMetadata("pass/"+id,{type:"json",consistency:"strong"});
 if(!r)return false;
 const next=await store.set("pass/"+id,JSON.stringify({...r.data,revoked:true}),{onlyIfMatch:r.etag});
 return next?.modified===true;
}
const initial=()=>({attempts:0,reserved:0,days:{},accounts:{}});
async function change(store,key,mutate){
 for(let attempt=0;attempt<8;attempt++){
  const prev=await store.getWithMetadata(key,{type:"json",consistency:"strong"}),state=prev?.data||initial();
  const result=mutate(state);if(!result.ok)return result;
  const r=await store.set(key,JSON.stringify(state),prev?{onlyIfMatch:prev.etag}:{onlyIfNew:true});
  if(r?.modified===true)return result;
  if(r?.modified!==false)throw Error("Atomic writes unavailable");
 }
 throw Error("Meter busy");
}
export async function reserve(store,account,micros,now=new Date(),p=policy()){
 if(account.periodKey&&account.periodKey!==month(now))return {ok:false,code:"AI_ALLOWANCE",remaining:0};
 if(account.pass&&!(Date.parse(account.pass.expires)>now.getTime()))return {ok:false,code:"AI_ALLOWANCE",remaining:0};
 const key="month/"+month(now),d=day(now);
 return change(store,key,s=>{
  const used=s.accounts[account.key]||0;
  s.bursts ||= {};
  const network=account.network||account.key,ms=now.getTime();
  const burst=s.bursts[network]&&ms-s.bursts[network].start<15*60e3?s.bursts[network]:{start:ms,n:0};
  if(used>=account.limit)return {ok:false,code:"AI_ALLOWANCE",remaining:0};
  if(burst.n>=15)return {ok:false,code:"AI_RATE",remaining:account.limit-used};
  if(s.attempts>=p.monthly||(s.days[d]||0)>=p.daily||s.reserved+micros>p.budget)return {ok:false,code:"AI_BUDGET",remaining:account.limit-used};
  burst.n++;s.bursts[network]=burst;
  for(const [k,v] of Object.entries(s.bursts))if(ms-v.start>=15*60e3)delete s.bursts[k];
  s.attempts++;s.reserved+=micros;s.days[d]=(s.days[d]||0)+1;s.accounts[account.key]=used+1;
  return {ok:true,remaining:account.limit-used-1,key,accountKey:account.key};
 });
}
export async function releaseAllowance(store,reservation){
 // Preserve global capacity reservation on uncertain provider failures.
 await change(store,reservation.key,s=>{s.accounts[reservation.accountKey]=Math.max(0,(s.accounts[reservation.accountKey]||0)-1);return {ok:true}});
}
export async function status(store,a,now=new Date()){
 const s=await read(store,"month/"+month(now))||initial();
 return {name:a.name,limit:a.limit,remaining:Math.max(0,a.limit-(s.accounts[a.key]||0)),period:a.pass||a.company?"this UTC calendar month":"today (UTC)",expires:a.pass?.expires||a.member?.expires||null};
}
export async function recordProviderUsage(store,reservation,model,usage){
 const input=usage?.input_tokens,output=usage?.output_tokens,rate=models[model];
 if(!rate||!Number.isSafeInteger(input)||!Number.isSafeInteger(output)||input<0||output<0||input>10000000||output>10000000)return;
 await change(store,reservation.key,s=>{s.providerUsage ||= {responses:0,inputTokens:0,outputTokens:0,estimatedMicros:0};const v=s.providerUsage;v.responses++;v.inputTokens+=input;v.outputTokens+=output;v.estimatedMicros+=Math.ceil(input*rate[0]+output*rate[1]);return {ok:true}});
}
export async function report(store,now=new Date()){
 const s=await read(store,"month/"+month(now))||initial(),p=policy();
 return {month:month(now),attempts:s.attempts,requestCap:p.monthly,reservedUSD:s.reserved/1e6,budgetUSD:p.budget/1e6,todayAttempts:s.days[day(now)]||0,dailyCap:p.daily,model:p.model,enabled:enabled(),providerUsage:s.providerUsage?{...s.providerUsage,estimatedUSD:s.providerUsage.estimatedMicros/1e6}:null};
}
