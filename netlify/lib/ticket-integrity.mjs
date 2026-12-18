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

export async function reconcileTicket(clients,audit,t){
 for(let i=0;i<8;i++){
 const prev=await clients.getWithMetadata(t.email,{type:"json",consistency:"strong"}),c=prev?.data||{email:t.email,firstSeen:t.created,tickets:[]};
 if(!c.tickets.includes(t.id)){
 c.tickets=[...c.tickets,t.id];
 if(!c.lastTicketAt||c.lastTicketAt<=t.created){Object.assign(c,{name:t.name,phone:t.phone||c.phone||"",company:t.company||c.company||"",location:t.location||c.location||"",lastTicketAt:t.created});}
 const w=await clients.set(t.email,JSON.stringify(c),prev?{onlyIfMatch:prev.etag}:{onlyIfNew:true});if(w?.modified===false)continue;if(w?.modified!==true)throw Error("Atomic CRM unavailable");
 }
 await flushTicketAudit(audit,t);return;
 }throw Error("CRM reconciliation busy");
}

export async function reconcileBatch(tickets,clients,audit,keys){
 const result={ok:0,failed:0};for(const key of keys.slice(0,100)){try{const t=await tickets.get(key,{type:"json",consistency:"strong"});if(!t)continue;await reconcileTicket(clients,audit,t);result.ok++}catch{result.failed++}}return result;
}

 // A page is supplied by an adapter; checkpoint advances only after all records succeed.
export async function reconcilePage({tickets,clients,audit,checkpoint,listPage}){
 const key="reconcile/checkpoint-v1",prev=await checkpoint.getWithMetadata(key,{type:"json",consistency:"strong"});
 const cursor=prev?.data?.cursor??null,page=await listPage(cursor);
 if(!Array.isArray(page.keys)||page.keys.length>100||!(page.next===null||typeof page.next==="string")||(page.next!==null&&page.next===cursor))throw Error("Invalid reconciliation page");
 const result=await reconcileBatch(tickets,clients,audit,page.keys);
 if(result.failed)return {...result,advanced:false};
 const w=await checkpoint.set(key,JSON.stringify({cursor:page.next}),prev?{onlyIfMatch:prev.etag}:{onlyIfNew:true});
 if(typeof w?.modified!=="boolean")throw Error("Checkpoint storage unavailable");
 return {...result,advanced:w.modified};
}
