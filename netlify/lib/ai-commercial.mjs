import * as schedule from "./schedule.mjs";
import {serviceQuoteSnapshot,serviceQuoteVersion,serviceQuoteAccepted,serviceQuoteView,servicePaymentPermitted} from "./service-quote.mjs";
import { AI_PRICES, estimateSupport } from "./pricing.mjs";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
const key="commercial/registry-v1",month=d=>d.toISOString().slice(0,7);
const id=()=>randomBytes(12).toString("hex"),hash=s=>createHash("sha256").update(s).digest("hex");
const blank=()=>({companies:{},members:{},orders:{},costs:{}});
const clean=(x,n=100)=>typeof x==="string"?x.trim().slice(0,n):"";
const integer=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const validId=x=>typeof x==="string"&&/^[a-f0-9]{24}$/.test(x);
const validMonth=x=>typeof x==="string"&&/^\d{4}-(0[1-9]|1[0-2])$/.test(x);
const safeRef=x=>typeof x==="string"&&/^[A-Za-z0-9._-]{3,80}$/.test(x);
const fail=error=>({ok:false,error});
async function read(store){return await store.get(key,{type:"json",consistency:"strong"})||blank()}
async function change(store,fn){
 for(let i=0;i<8;i++){
  const prev=await store.getWithMetadata(key,{type:"json",consistency:"strong"}),s=prev?.data||blank();
  const result=fn(s);if(!result.ok||result.replay)return result;
  const r=await store.set(key,JSON.stringify(s),prev?{onlyIfMatch:prev.etag}:{onlyIfNew:true});
  if(r?.modified===true)return result;
  if(r?.modified!==false)throw Error("Atomic account storage unavailable");
 }throw Error("Account storage busy");
}
export const enabled=()=>process.env.AI_COMMERCIAL_ENABLED==="true";
const active=(s,cid)=>validId(cid)&&s.companies[cid]&&!s.companies[cid].suspended;
export async function createCompany(store,b,plans,now=new Date()){
 const name=clean(b.name),plan=b.plan;
 if(!name||!Object.hasOwn(plans,plan)||plan==="session")return fail("Enter a company name and valid pilot plan.");
 return change(store,s=>{if(Object.keys(s.companies).length>=200)return fail("Pilot company capacity reached.");const c={id:id(),name,plan,suspended:false,created:now.toISOString()};c.createdBy=clean(b.actor,150);s.companies[c.id]=c;return {ok:true,company:c}});
}
export async function setCompany(store,b){
 return change(store,s=>{if(!validId(b.id)||!s.companies[b.id]||typeof b.suspended!=="boolean")return fail("Invalid company or state.");s.companies[b.id].suspended=b.suspended;s.companies[b.id].updatedBy=clean(b.actor,150);return {ok:true}});
}
export async function issueMember(store,b,now=new Date()){
 const label=clean(b.label);
 if(!label||!["support","billing"].includes(b.role))return fail("Enter a member label and role.");
 const memberId=id(),secret=randomBytes(32).toString("hex");
 return change(store,s=>{if(!active(s,b.companyId))return fail("Company is inactive or unknown.");if(Object.keys(s.members).length>=1000)return fail("Pilot member capacity reached.");
 const m={id:memberId,companyId:b.companyId,label,role:b.role,issuedBy:clean(b.actor,150),digest:hash(secret),revoked:false,expires:new Date(now.getTime()+90*864e5).toISOString()};s.members[m.id]=m;return {ok:true,id:m.id,expires:m.expires,token:"co."+m.id+"."+secret}});
}
export async function revokeMember(store,b){return change(store,s=>{if(!validId(b.id)||!s.members[b.id])return fail("Member not found.");s.members[b.id].revoked=true;s.members[b.id].revokedBy=clean(b.actor,150);return {ok:true}})}
export async function authenticate(store,token,plans,now=new Date()){
 const match=/^co\.([a-f0-9]{24})\.([a-f0-9]{64})$/.exec(String(token||""));if(!match||!enabled())return null;
 const s=await read(store),m=s.members[match[1]];
 if(!m||m.revoked||!(Date.parse(m.expires)>now.getTime())||!active(s,m.companyId)||!/^[a-f0-9]{64}$/.test(m.digest))return null;
 if(!timingSafeEqual(Buffer.from(m.digest,"hex"),Buffer.from(hash(match[2]),"hex")))return null;
 const c=s.companies[m.companyId],plan=plans[c.plan];if(!plan)return null;
 const extra=Object.values(s.orders).filter(o=>o.companyId===c.id&&o.kind!=="service"&&o.state==="confirmed"&&o.period===month(now)).reduce((n,o)=>n+o.credits,0);
 return {key:"company:"+c.id,name:c.name+" · "+plan.name,limit:plan.limit+extra,company:{id:c.id,name:c.name,plan:c.plan},member:{id:m.id,label:m.label,role:m.role||"support",expires:m.expires},periodKey:month(now)};
}
export async function requestCredits(store,a,b,now=new Date()){
 if(!a?.company||a.member.role!=="billing"||!integer(b.credits,1,10000))return fail("Only billing contacts can request 1–10,000 additional credits.");
 return change(store,s=>{if(!active(s,a.company.id)||s.members[a.member.id]?.revoked!==false)return fail("Account inactive.");if(Object.keys(s.orders).length>=2000)return fail("Pilot order capacity reached.");
 if(Object.values(s.orders).filter(o=>o.companyId===a.company.id&&o.state==="requested").length>=5)return fail("Please wait for existing requests to be reviewed.");
 const o={id:id(),kind:"credits",companyId:a.company.id,memberId:a.member.id,requestedCredits:b.credits,state:Object.hasOwn(AI_PRICES,b.credits)?"quoted":"requested",...(Object.hasOwn(AI_PRICES,b.credits)?{credits:b.credits,amountCents:AI_PRICES[b.credits],currency:"ZAR",quotedAt:now.toISOString(),quotedBy:"approved-rate-card"}:{}),created:now.toISOString()};s.orders[o.id]=o;return {ok:true,order:o}});
}
export async function quoteOrder(store,b,now=new Date()){
 if(!validId(b.id)||!integer(b.credits,1,10000)||!integer(b.amountCents,5000,100000000))return fail("AI credit quotes must be at least R50.");
 return change(store,s=>{const o=s.orders[b.id];if(!o||o.kind==="service"||o.state!=="requested"||!active(s,o.companyId))return fail("Request is no longer available.");
 Object.assign(o,{state:"quoted",credits:b.credits,amountCents:b.amountCents,currency:"ZAR",quotedAt:now.toISOString(),quotedBy:clean(b.actor,150)});return {ok:true,order:o}});
}
export async function confirmOrder(store,b,now=new Date()){
 if(!validId(b.id)||!safeRef(b.reference)||b.verified!==true)return fail("Confirm that the external payment was independently verified and enter its reference.");
 const reference=b.reference.toUpperCase();
 return change(store,s=>{const o=s.orders[b.id];if(!o||o.state!=="quoted"||!active(s,o.companyId))return fail("Only an active quoted request can be confirmed.");
 if(!servicePaymentPermitted(o))return fail("Customer acceptance of the exact service quote is required.");
 if(o.kind==="service"&&b.amountCents!==o.amountCents)return fail("Verified payment amount must match the accepted quotation.");
 if(Object.values(s.orders).some(x=>x.reference===reference||x.liveReference===reference))return fail("Payment reference already used.");
 const period=month(now),total=Object.values(s.orders).filter(x=>x.companyId===o.companyId&&x.kind!=="service"&&x.state==="confirmed"&&x.period===period).reduce((n,x)=>n+x.credits,0);
 if(o.kind!=="service"&&total+o.credits>100000)return fail("Monthly pilot credit capacity reached.");
 Object.assign(o,{state:"confirmed",reference,period,confirmedAt:now.toISOString(),method:"manual-verification",...(o.kind==="service"?{fulfilment:"awaiting scheduling"}:{}),confirmedBy:clean(b.actor,150)});return {ok:true,order:o}});
}
export async function cancelOrder(store,b){return change(store,s=>{const o=validId(b.id)&&s.orders[b.id];if(!o||!["requested","quoted"].includes(o.state))return fail("Only pending requests can be cancelled.");o.state="cancelled";o.cancelledBy=clean(b.actor,150);return {ok:true}})}
export async function recordCost(store,b){
 if(!validMonth(b.period)||!integer(b.amountCents,0,100000000)||!safeRef(b.reference)||b.verified!==true)return fail("Enter a verified monthly ZAR cost and reconciliation reference.");
 return change(store,s=>{if(s.costs[b.period])return fail("Cost already recorded for this month; correction workflow required.");s.costs[b.period]={amountCents:b.amountCents,reference:b.reference,recordedAt:new Date().toISOString(),recordedBy:clean(b.actor,150)};return {ok:true}});
}
export async function clientView(store,a){
 if(!a?.company)return null;const s=await read(store);
 return {company:a.company,member:a.member,orders:a.member.role!=="billing"?[]:Object.values(s.orders).filter(x=>x.companyId===a.company.id).map(({job,...o})=>({...Object.fromEntries(["id","kind","serviceType","summary","state","credits","requestedCredits","amountCents","currency","estimate","preferredAt","scope","fulfilment","period","created"].filter(k=>Object.hasOwn(o,k)).map(k=>[k,o[k]])),serviceQuote:o.kind==="service"?serviceQuoteView(o):null,sourceTicketId:o.sourceTicketId&&s.ticketLinks?.[o.sourceTicketId]?.companyId===o.companyId?o.sourceTicketId:null,job:job?{engineer:job.engineer,start:job.start,end:job.end,state:job.state,sandbox:job.sandbox,report:job.report?{summary:job.report.summary,outcome:job.report.outcome,minutes:job.report.minutes,issuedAt:job.report.issuedAt,response:job.report.response?{decision:job.report.response.decision,at:job.report.response.at}:null}:null}:null}))};
}
export async function adminView(store,now=new Date()){
 const s=await read(store),period=month(now),orders=Object.values(s.orders),revenueCents=orders.filter(o=>o.period===period&&o.state==="confirmed").reduce((n,o)=>n+o.amountCents,0);
 const creditReceiptsCents=orders.filter(o=>o.kind!=="service"&&o.period===period&&o.state==="confirmed").reduce((n,o)=>n+o.amountCents,0);
 const serviceReceiptsCents=revenueCents-creditReceiptsCents;
 const cost=s.costs[period]?.amountCents??null;
 const sum=(rows)=>rows.reduce((n,o)=>n+(Number.isInteger(o.amountCents)?o.amountCents:0),0);
 const finance={quotedCents:sum(orders.filter(o=>o.state==="quoted")),sandboxPaidCents:sum(orders.filter(o=>o.state==="sandbox_paid")),sandboxStatementCents:orders.reduce((n,o)=>n+(o.sandboxStatement?.amountCents||0),0),pendingRequests:orders.filter(o=>o.state==="requested").length,recordedMinutes:orders.filter(o=>o.kind==="service").reduce((n,o)=>n+(o.job?.entries||[]).reduce((m,e)=>m+(Number.isInteger(e.minutes)?e.minutes:0),0),0)};
 return {sandboxCostReport:sandboxCostReport(s),finance,ticketLinks:s.ticketLinks||{},period,companies:Object.values(s.companies),members:Object.values(s.members).map(({digest,...m})=>m),orders:orders.map(o=>({...o,serviceQuote:o.kind==="service"?serviceQuoteView(o):null})),revenueCents,creditReceiptsCents,serviceReceiptsCents,verifiedCostCents:cost,contributionCents:cost===null?null:creditReceiptsCents-cost,paymentCollectionEnabled:false};
}

export async function requestService(store,a,b,now=new Date()){
 const summary=clean(b.summary,500),type=b.serviceType;
 let estimate=null;if(b.minutes!==undefined){try{estimate=estimateSupport(type,b.minutes,b.afterHours===true)}catch{return fail("Invalid labour estimate.");}}
 if(!a?.company||a.member.role!=="billing"||!["remote","onsite","project"].includes(type)||!summary)return fail("A billing contact must select a service and describe the request.");
 return change(store,s=>{if(!active(s,a.company.id)||s.members[a.member.id]?.revoked!==false)return fail("Account inactive.");
 if(Object.keys(s.orders).length>=2000||Object.values(s.orders).filter(o=>o.companyId===a.company.id&&o.state==="requested").length>=5)return fail("Please wait for pending requests to be reviewed.");
 const o={id:id(),kind:"service",companyId:a.company.id,memberId:a.member.id,serviceType:type,summary,state:"requested",...(estimate?{estimate:{...estimate,afterHours:b.afterHours===true}}:{}),created:now.toISOString()};s.orders[o.id]=o;return {ok:true,order:o}});
}
export async function quoteService(store,b,now=new Date()){
 const scope=clean(b.scope,500);
 if(!validId(b.id)||!scope||!integer(b.amountCents,1,100000000))return fail("Enter agreed service scope and total ZAR amount in cents.");
 return change(store,s=>{const o=s.orders[b.id];if(!o||o.kind!=="service"||o.state!=="requested"||!active(s,o.companyId))return fail("Service request unavailable.");
 const varianceReason=clean(b.varianceReason,500);
 if(Number.isInteger(o.estimate?.amountCents)&&o.estimate.amountCents!==b.amountCents&&!varianceReason)return fail("Explain the difference between estimated labour and the agreed quotation.");
 Object.assign(o,{state:"quoted",scope,amountCents:b.amountCents,currency:"ZAR",quotedAt:now.toISOString(),quotedBy:clean(b.actor,150),quoteAcceptanceRequired:true,...(varianceReason?{varianceReason}:{})});return {ok:true,order:o}});
}
// Only an authenticated current billing member may accept an exact quotation.
export async function acceptServiceQuote(store,a,b,now=new Date()){
 if(!a?.company||a.member?.role!=="billing"||!validId(b?.id)||typeof b.version!=="string"||! /^[a-f0-9]{64}$/.test(b.version)||b.accepted!==true)return fail("Review and explicitly accept the service quotation.");
 return change(store,s=>{
 const o=s.orders[b.id],m=s.members[a.member.id],c=s.companies[a.company.id];
 if(!o||!c||c.suspended||!m||m.revoked!==false||m.role!=="billing"||m.companyId!==c.id||!(Date.parse(m.expires)>now.getTime())||o.companyId!==c.id||o.kind!=="service"||o.state!=="quoted")return fail("Service quotation unavailable.");
 if(o.sourceTicketId&&s.ticketLinks?.[o.sourceTicketId]?.companyId!==o.companyId)return fail("Linked ticket requires company ownership review.");
 const snapshot=serviceQuoteSnapshot(o),version=serviceQuoteVersion(o);
 if(!snapshot||version!==b.version||now.getTime()<Date.parse(snapshot.quotedAt))return fail("Quotation has changed or is incomplete; refresh before accepting.");
 if(o.quoteAcceptance)return serviceQuoteAccepted(o)?{ok:true,replay:true,serviceQuote:serviceQuoteView(o)}:fail("Quotation acceptance evidence requires review.");
 o.quoteAcceptance={version,snapshot,memberId:m.id,acceptedAt:now.toISOString()};
 return {ok:true,serviceQuote:serviceQuoteView(o)};
 });
}
export async function fulfilService(store,b){
 return change(store,s=>{const o=validId(b.id)&&s.orders[b.id];if(!o||o.kind!=="service"||o.state!=="confirmed")return fail("Only confirmed services can be updated.");
 const allowed={"awaiting scheduling":"scheduled",scheduled:"completed"};if(allowed[o.fulfilment]!==b.fulfilment)return fail("Invalid fulfilment transition.");
 o.fulfilment=b.fulfilment;o.fulfilmentBy=clean(b.actor,150);return {ok:true}});
}
export async function beginSandbox(store,a,b,now=new Date()){
 return change(store,s=>{const o=validId(b.id)&&s.orders[b.id];
 if(!a?.company||a.member.role!=="billing"||!active(s,a.company.id)||!o||o.companyId!==a.company.id||o.state!=="quoted"||!integer(o.amountCents,o.kind==="service"?500:5000,100000000))return fail("Only your own eligible quoted order can be tested (AI minimum R50; service minimum R5).");
 if(!servicePaymentPermitted(o))return fail("Customer acceptance of the exact service quote is required.");
 const m=s.members[a.member.id];if(!m||m.revoked!==false||m.role!=="billing"||m.companyId!==o.companyId||!(Date.parse(m.expires)>now.getTime()))return fail("Account inactive.");
 o.state="sandbox_pending";o.sandboxStartedAt=now.toISOString();return {ok:true,order:o}});
}
export async function completeSandbox(store,notice){
 return change(store,s=>{const o=validId(notice.id)&&s.orders[notice.id];
 if(!o||o.amountCents!==notice.amountCents||!["sandbox_pending","sandbox_paid"].includes(o.state))return fail("Sandbox order or amount does not match.");
 if(o.state==="sandbox_paid")return o.sandboxReference===notice.reference?{ok:true}:fail("Sandbox payment already recorded.");
 if(Object.values(s.orders).some(x=>x.sandboxReference===notice.reference))return fail("Sandbox payment reference already used.");
 o.state="sandbox_paid";o.sandboxReference=notice.reference;o.sandboxPaidAt=new Date().toISOString();return {ok:true}});
}

export async function requestAppointment(store,a,b,now=new Date()){
 const preferred=typeof b.preferred==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(b.preferred)?Date.parse(b.preferred+"+02:00"):NaN;
 if(!Number.isFinite(preferred)||preferred<=now.getTime()||preferred>now.getTime()+90*864e5)return fail("Choose a future appointment within 90 days (South African time).");
 return change(store,s=>{const o=validId(b.id)&&s.orders[b.id];if(!a?.company||a.member.role!=="billing"||!active(s,a.company.id)||s.members[a.member.id]?.revoked!==false||!o||o.companyId!==a.company.id||o.kind!=="service"||!["requested","quoted","confirmed","sandbox_paid"].includes(o.state)||o.job?.state)return fail("Appointment request unavailable.");o.preferredAt=new Date(preferred).toISOString();return {ok:true};});
}
export async function manageJob(store,b,now=new Date()){
 return change(store,s=>{const o=validId(b.id)&&s.orders[b.id];if(!o||o.kind!=="service"||!active(s,o.companyId)||!["confirmed","sandbox_paid"].includes(o.state))return fail("Only verified service orders can be scheduled.");
 const sandbox=o.state==="sandbox_paid";
 if(b.step==="assign"){const engineer=clean(b.engineer,100),start=Date.parse(String(b.start||"")+"+02:00"),duration=b.duration;if(!engineer||!Number.isFinite(start)||start<=now.getTime()||!integer(duration,15,480)||o.job)return fail("Enter a future appointment, engineer and duration.");const end=start+duration*60000;
 if(Object.values(s.orders).some(x=>x.job&&x.job.engineer.toLowerCase()===engineer.toLowerCase()&&x.job.sandbox===sandbox&&x.job.state!=="completed"&&Date.parse(x.job.start)<end&&Date.parse(x.job.end)>start))return fail("Engineer has an overlapping booking.");
 o.job={engineer,start:new Date(start).toISOString(),end:new Date(end).toISOString(),state:"scheduled",sandbox,entries:[],assignedBy:clean(b.actor,150)};return {ok:true};}
 const j=o.job;if(!j)return fail("Assign the job first.");if(j.staffId)return fail("Use the staff workspace for staff-linked jobs.");
 if(b.step==="start"&&j.state==="scheduled"){j.state="in progress";j.startedAt=now.toISOString();return {ok:true};}
 if(b.step==="time"&&j.state==="in progress"&&integer(b.minutes,1,480)&&j.entries.length<100){const note=clean(b.note,300);if(!note)return fail("Enter a work note.");j.entries.push({minutes:b.minutes,note,at:now.toISOString(),by:clean(b.actor,150)});return {ok:true};}
 if(b.step==="complete"&&j.state==="in progress"&&j.entries.length){j.state="completed";j.completedAt=now.toISOString();return {ok:true};}
 return fail("Invalid job transition or time entry.");});
}

 // Explicit administrator-reviewed links; never merge by name or email.
export async function linkTicket(store,b,now=new Date()){
 return change(store,s=>{
  if(!validId(b.companyId)||!s.companies[b.companyId]||typeof b.ticketId!=="string"||b.ticketId.length>100)return fail("Unknown company or ticket.");
  s.ticketLinks??={};
  const previous=s.ticketLinks[b.ticketId];
  if(b.unlink===true){if(previous?.companyId!==b.companyId)return fail("Link changed; refresh.");if(Object.values(s.orders).some(o=>o.sourceTicketId===b.ticketId&&o.state!=="cancelled"))return fail("Ticket has a non-cancelled service order; preserve the company link.");delete s.ticketLinks[b.ticketId];return {ok:true};}
  if(previous&&previous.companyId!==b.companyId)return fail("Ticket already linked to another company. Review and unlink first.");
  if(previous?.companyId===b.companyId)return {ok:true,replay:true};
  s.ticketLinks[b.ticketId]={companyId:b.companyId,actor:clean(b.actor,150),at:now.toISOString()};return {ok:true};
 });
}

export async function staffJobs(store,me){
 const s=await read(store);
 return Object.values(s.orders).filter(o=>o.kind==="service"&&["confirmed","sandbox_paid"].includes(o.state)&&active(s,o.companyId)&&(me.role!=="engineer"||o.job?.staffId===me.id)).map(o=>({id:o.id,company:s.companies[o.companyId].name,serviceType:o.serviceType,summary:o.summary,sandbox:o.state==="sandbox_paid",job:o.job?{staffId:o.job.staffId,engineer:o.job.engineer,start:o.job.start,end:o.job.end,state:o.job.state,acceptedAt:o.job.acceptedAt,report:o.job.report,entries:o.job.entries}:null}));
}
export async function staffJobAction(store,me,b,engineer,now=new Date()){
 return change(store,s=>{
 const o=validId(b.id)&&s.orders[b.id];
 if(!o||o.kind!=="service"||!active(s,o.companyId)||!["confirmed","sandbox_paid"].includes(o.state))return fail("Job unavailable.");
 if((o.quoteAcceptanceRequired===true||o.quoteAcceptance)&&!serviceQuoteAccepted(o))return fail("Service quote acceptance evidence requires review.");
 const j=o.job;
 if(b.step==="linkLegacy"){
 if(!["admin","manager"].includes(me.role)||!engineer||!j||j.staffId||j.state!=="completed"||!clean(b.reason,300))return fail("Only completed legacy jobs can be linked with a reason.");
 j.legacyAssignment={engineer:j.engineer,linkedBy:me.id,linkedAt:now.toISOString(),reason:clean(b.reason,300)};
 j.staffId=engineer.id;j.engineer=engineer.name;return {ok:true};
 }
 if(["assign","reschedule"].includes(b.step)){
 if(!["admin","manager"].includes(me.role)||!engineer||(b.step==="assign"?!!j:!j||j.state!=="scheduled"||!j.staffId||!clean(b.reason,300)))return fail("Assignment unavailable.");
 const start=schedule.localDate(b.start),duration=b.duration,end=start+duration*60000;
 if(!Number.isFinite(start)||start<=now.getTime()||!integer(duration,15,480))return fail("Enter future SAST appointment and duration.");
 const profile=s.availability?.[engineer.id],travel=o.serviceType==="onsite"?(profile?.travel||0):0;
 if(!schedule.available(profile,start,end,travel))return fail("Engineer unavailable; configure working hours first.");
 if(schedule.conflicts(Object.fromEntries(Object.entries(s.orders).filter(([id])=>id!==o.id)),engineer,start,end,travel))return fail("Overlapping booking or travel buffer.");
 const history=j?[...(j.history||[]),{staffId:j.staffId,engineer:j.engineer,start:j.start,end:j.end,reason:clean(b.reason,300),by:me.id,at:now.toISOString()}]:[];if(history.length>100)return fail("Reschedule limit reached.");
 o.job={history,staffId:engineer.id,engineer:engineer.name,travel,start:new Date(start).toISOString(),end:new Date(end).toISOString(),state:"scheduled",sandbox:o.state==="sandbox_paid",entries:[],assignedBy:me.id};return {ok:true};
 }
 if(!["admin","manager","engineer"].includes(me.role)||!j||!j.staffId||me.role==="engineer"&&j.staffId!==me.id)return fail("Job unavailable.");
 if(b.step==="accept"&&j.state==="scheduled"&&me.id===j.staffId){j.acceptedAt=now.toISOString();return {ok:true};}
 if(b.step==="start"&&j.state==="scheduled"&&j.acceptedAt){j.state="in progress";j.startedAt=now.toISOString();return {ok:true};}
 if(b.step==="time"&&j.state==="in progress"&&integer(b.minutes,1,480)&&j.entries.length<100&&clean(b.note,300)){j.entries.push({minutes:b.minutes,note:clean(b.note,300),at:now.toISOString(),by:me.id});return {ok:true};}
 if(b.step==="complete"&&j.state==="in progress"&&j.entries.length){j.state="completed";j.completedAt=now.toISOString();return {ok:true};}
 if(b.step==="report"){
 if(j.state!=="completed")return fail("Only completed jobs can have service reports.");
 if(j.report)return fail("A service report has already been issued.");
 const summary=clean(b.summary,2000);
 if(!summary)return fail("Enter a customer-visible service summary.");
 if(!["resolved","follow-up required"].includes(b.outcome))return fail("Select a valid service outcome.");
 if(!Array.isArray(j.entries)||!j.entries.length||j.entries.some(x=>!Number.isInteger(x.minutes)||x.minutes<1))return fail("Valid recorded work time is required.");
 j.report={summary,outcome:b.outcome,minutes:j.entries.reduce((n,x)=>n+x.minutes,0),issuedAt:now.toISOString(),by:me.id};return {ok:true};
 }
 return fail("Invalid job transition.");
 });
}

export async function availabilityView(store,me,engineers){
 const s=await read(store);return engineers.filter(e=>me.role!=="engineer"||e.id===me.id).map(e=>({id:e.id,name:e.name,profile:s.availability?.[e.id]||null}));
}
export async function saveAvailability(store,me,b,engineer,now=new Date()){
 const p=schedule.profile(b);if(!p||!engineer||!["admin","manager"].includes(me.role))return fail("Invalid availability profile.");
 return change(store,s=>{for(const o of Object.values(s.orders)){const j=o.job;if(j?.staffId===engineer.id&&j.state!=="completed"&&Date.parse(j.end)>now.getTime()&&!schedule.available(p,Date.parse(j.start),Date.parse(j.end),Math.max(j.travel||0,o.serviceType==="onsite"?p.travel:0)))return fail("Availability conflicts with an existing booking.");}
 s.availability??={};s.availability[engineer.id]={...p,updatedBy:me.id};return {ok:true};});
}
export async function recommendStaff(store,engineers,b,now=new Date()){
 const s=await read(store),o=validId(b.id)&&s.orders[b.id],start=schedule.localDate(b.start),duration=b.duration,end=start+duration*60000;
 if(!o||o.kind!=="service"||o.job||!active(s,o.companyId)||!["confirmed","sandbox_paid"].includes(o.state)||!Number.isFinite(start)||start<=now.getTime()||!integer(duration,15,480))return [];
 return engineers.flatMap(e=>{const p=s.availability?.[e.id],travel=o.serviceType==="onsite"?(p?.travel||0):0;if(!schedule.available(p,start,end,travel)||schedule.conflicts(s.orders,e,start,end,travel))return [];
 const day=new Date(start+7200000).toISOString().slice(0,10),minutes=Object.values(s.orders).filter(x=>x.job?.staffId===e.id&&new Date(Date.parse(x.job.start)+7200000).toISOString().slice(0,10)===day).reduce((n,x)=>n+(Date.parse(x.job.end)-Date.parse(x.job.start))/60000,0);
 return [{id:e.id,name:e.name,bookedMinutes:minutes,skills:p.skills}];}).sort((a,b)=>a.bookedMinutes-b.bookedMinutes||a.name.localeCompare(b.name));
}

export async function respondServiceReport(store,a,b,now=new Date()){
 return change(store,s=>{const o=validId(b.id)&&s.orders[b.id],r=o?.job?.report;
 if(!a?.company||a.member.role!=="billing"||!active(s,a.company.id)||s.members[a.member.id]?.revoked!==false||!o||o.companyId!==a.company.id||o.kind!=="service"||o.job.state!=="completed"||!r||r.response||!["accepted","disputed"].includes(b.decision))return fail("Report response unavailable.");
 const note=clean(b.note,500);if(b.decision==="disputed"&&!note)return fail("Provide a reason for the dispute.");
 r.response={decision:b.decision,note,memberId:a.member.id,at:now.toISOString()};return {ok:true};});
}

export async function ticketService(store,me,t,b,now=new Date()){
 const summary=clean(b.summary,500);
 if(!["admin","manager"].includes(me.role)||!summary||!["remote","onsite","project"].includes(b.serviceType))return fail("Select service type and customer-visible scope.");
 return change(store,s=>{
 const companyId=s.ticketLinks?.[t.id]?.companyId;
 if(!companyId||!active(s,companyId))return fail("Link this ticket to an active CRM company first.");
 if(Object.values(s.orders).some(o=>o.sourceTicketId===t.id&&o.state!=="cancelled"))return fail("A service order already exists for this ticket.");
 if(Object.keys(s.orders).length>=2000)return fail("Order limit reached.");
 const o={id:id(),kind:"service",companyId,sourceTicketId:t.id,serviceType:b.serviceType,summary,state:"requested",created:now.toISOString(),requestedBy:me.id};
 s.orders[o.id]=o;return {ok:true,order:o};
 });
}
export async function sandboxStatement(store,me,b,now=new Date()){
 if(!["admin","commercial"].includes(me.role))return fail("Forbidden.");
 return change(store,s=>{
 const o=s.orders[b.id];
 if(!o||o.kind!=="service"||o.state!=="sandbox_paid"||o.job?.report?.response?.decision!=="accepted"||!integer(o.amountCents,500,100000000))return fail("A sandbox-paid service with accepted report is required.");
 if(o.sandboxStatement)return {ok:true,statement:o.sandboxStatement};
 o.sandboxStatement={id:"TEST-"+o.id,amountCents:o.amountCents,currency:"ZAR",issuedAt:now.toISOString(),issuedBy:me.id,description:o.scope||o.summary,notTaxInvoice:true};
 return {ok:true,statement:o.sandboxStatement};
 });
}

export async function recordSandboxCost(store,me,b,now=new Date()){
 if(!["admin","commercial"].includes(me.role))return fail("Forbidden.");
 const note=clean(b.note,300),reference=clean(b.reference,80);
 if(!note||!safeRef(reference)||!integer(b.amountCents,0,100000000))return fail("Enter a valid synthetic cost, explanation and unique reference.");
 return change(store,s=>{
 s.sandboxCosts??={};
 const ref=reference.toUpperCase();
 if(Object.hasOwn(s.sandboxCosts,ref))return fail("Cost reference already used.");
 if(Object.keys(s.sandboxCosts).length>=2000)return fail("Cost ledger capacity reached.");
 const o=b.kind==="overhead"?null:s.orders[b.id];
 if(b.kind!=="overhead"&&(!o||o.kind!=="service"||o.state!=="sandbox_paid"||o.job?.state!=="completed"))return fail("Select a completed sandbox-paid service.");
 if(!["labour","travel","parking","materials","subcontractor","other","overhead"].includes(b.kind))return fail("Invalid cost category.");
 let amountCents=b.amountCents,minutes=null;
 if(b.kind==="labour"){
 if(Object.values(s.sandboxCosts).some(x=>x.orderId===o.id&&x.kind==="labour"))return fail("Labour cost already recorded.");
 minutes=(o.job.entries||[]).reduce((n,e)=>n+(Number.isSafeInteger(e.minutes)&&e.minutes>0?e.minutes:0),0);
 if(!minutes)return fail("Recorded work time required.");
 amountCents=Math.round(minutes*b.amountCents/60);
 }
 const entry={reference:ref,kind:b.kind,orderId:o?.id||null,amountCents,note,minutes,...(b.kind==="labour"?{hourlyCostCents:b.amountCents}:{}),at:now.toISOString(),by:me.id,sandbox:true};
 s.sandboxCosts[ref]=entry;return {ok:true,entry};
 });
}
function sandboxCostReport(s){
 const entries=Object.values(s.sandboxCosts||{}),jobs=Object.values(s.orders).filter(o=>o.kind==="service"&&o.state==="sandbox_paid"&&o.job?.state==="completed").map(o=>{
 const costs=entries.filter(e=>e.orderId===o.id),labour=costs.find(e=>e.kind==="labour"),direct=costs.filter(e=>e.kind!=="labour").reduce((n,e)=>n+e.amountCents,0);
 return {id:o.id,amountCents:o.amountCents,labourCents:labour?.amountCents??null,directCents:direct,contributionCents:labour?o.amountCents-labour.amountCents-direct:null};
 });
 return {entries,jobs,overheadCents:entries.filter(e=>e.kind==="overhead").reduce((n,e)=>n+e.amountCents,0),recordedContributionCents:jobs.filter(j=>j.contributionCents!==null).reduce((n,j)=>n+j.contributionCents,0),uncostedJobs:jobs.filter(j=>j.contributionCents===null).length};
}
