import {createHash,randomUUID} from "node:crypto";
const hash=x=>createHash("sha256").update(JSON.stringify(x)).digest("hex");
function event(t,e){const entry={id:randomUUID(),at:new Date().toISOString(),target:t.id,...e};t.auditOutbox=[...(t.auditOutbox||[]),entry];return entry}
export async function ticketCreate(store,t,payload,requestId){
 t.requestFingerprint=hash({payload,requestId});event(t,{who:t.email,action:"ticket.created"});
 const w=await store.set(t.id,JSON.stringify(t),{onlyIfNew:true});if(w?.modified===true)return {ok:true,ticket:t};if(w?.modified!==false)throw Error("Atomic storage unavailable");
 const old=await store.get(t.id,{type:"json",consistency:"strong"});return old?.requestFingerprint===t.requestFingerprint?{ok:true,replay:true,ticket:old}:{ok:false,error:"Request ID already used."};
}
export async function ticketCommit(store,t,etag,e){event(t,e);const w=await store.set(t.id,JSON.stringify(t),{onlyIfMatch:etag});if(typeof w?.modified!=="boolean")throw Error("Atomic storage unavailable");return w.modified}
export async function flushTicketAudit(store,t){for(const e of t.auditOutbox||[]){const w=await store.set("ticket-"+e.id,JSON.stringify(e),{onlyIfNew:true});if(typeof w?.modified!=="boolean")throw Error("Audit storage unavailable");}}
