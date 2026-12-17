import * as commercial from "./ai-commercial.mjs";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { getStore } from "@netlify/blobs";
import {inspectAIProductionPolicy,productionAIEnabled} from "./production-ai-policy.mjs";
import {productionStore} from "./production-policy.mjs";
// Pilot allowance policy; passes expire at the end of the UTC calendar month.
export const plans=Object.freeze({payg:{name:"Pay as you use IT",limit:0},session:{name:"AI troubleshooting pass",limit:15},standalone:{name:"AI support subscription",limit:100},essential:{name:"Essential IT",limit:150},professional:{name:"Professional IT",limit:400},managed:{name:"Managed IT",limit:1000}});
export const freeLimit=5;
const hash=v=>createHash("sha256").update(v).digest("hex");
export function policy(){return inspectAIProductionPolicy(process.env)}
export function enabled(){return productionAIEnabled(process.env)}
export function estimatedMicros(model,payload,p=policy()){
 if(model!==p.model)throw Error("Unpriced AI model");
 return Math.ceil((Buffer.byteLength(JSON.stringify(payload),"utf8")+4096)*p.input+700*p.output);
}
export function storeFor(req){return productionStore(req,process.env,"ai",getStore);}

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
 if(!Number.isSafeInteger(micros)||micros<1||!Number.isSafeInteger(account?.limit)||account.limit<0||typeof account.key!=="string"||!account.key||!Number.isSafeInteger(p.budget)||p.budget<1)throw Error("Invalid reservation");
 const reservationId=randomBytes(16).toString("hex");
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
  s.reservations??={};s.reservations[reservationId]={accountKey:account.key,restored:false,usageRecorded:false};
  return {ok:true,remaining:account.limit-used-1,key,accountKey:account.key,reservationId};
 });
}
export async function releaseAllowance(store,reservation){
 // Preserve global capacity reservation on uncertain provider failures.
 await change(store,reservation.key,s=>{const r=s.reservations?.[reservation.reservationId];if(!r||r.accountKey!==reservation.accountKey)return {ok:false};if(!r.restored){s.accounts[r.accountKey]=Math.max(0,(s.accounts[r.accountKey]||0)-1);r.restored=true}return {ok:true}});
}
export async function status(store,a,now=new Date()){
 const s=await read(store,"month/"+month(now))||initial();
 return {name:a.name,limit:a.limit,remaining:Math.max(0,a.limit-(s.accounts[a.key]||0)),period:a.pass||a.company?"this UTC calendar month":"today (UTC)",expires:a.pass?.expires||a.member?.expires||null};
}
export async function recordProviderUsage(store,reservation,model,usage,p=policy()){
 const input=usage?.input_tokens,output=usage?.output_tokens;
 if(model!==p.model||!Number.isSafeInteger(input)||!Number.isSafeInteger(output)||input<0||output<0||input>10000000||output>10000000)return;
 await change(store,reservation.key,s=>{const r=s.reservations?.[reservation.reservationId];if(!r||r.accountKey!==reservation.accountKey)return {ok:false};if(r.usageRecorded)return {ok:true};r.usageRecorded=true;s.providerUsage ||= {responses:0,inputTokens:0,outputTokens:0,estimatedMicros:0};const v=s.providerUsage;v.responses++;v.inputTokens+=input;v.outputTokens+=output;v.estimatedMicros+=Math.ceil(input*p.input+output*p.output);return {ok:true}});
}
export async function report(store,now=new Date()){
 const s=await read(store,"month/"+month(now))||initial(),p=policy();
 return {month:month(now),attempts:s.attempts,requestCap:p.monthly,reservedUSD:s.reserved/1e6,budgetUSD:p.budget/1e6,todayAttempts:s.days[day(now)]||0,dailyCap:p.daily,model:p.model,enabled:enabled(),providerUsage:s.providerUsage?{...s.providerUsage,estimatedUSD:s.providerUsage.estimatedMicros/1e6}:null};
}
