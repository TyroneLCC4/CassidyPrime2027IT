// Temporary Phase 10F preview diagnostic. REMOVE before a production release.
import {ticketCreate,ticketCommit,reconcileTicket} from "../lib/ticket-integrity.mjs";
import {provisionInitialAdmin} from "../lib/staff.mjs";
import {reserve,releaseAllowance,status,recordProviderUsage} from "../lib/ai-meter.mjs";
import {productionAIEnabled,inspectAIProductionPolicy} from "../lib/production-ai-policy.mjs";
import {rehearseLivePayment,productionPaymentEnabled} from "../lib/production-payment.mjs";
import {paramString,signature} from "../lib/payfast.mjs";
import {estimateSupport} from "../lib/pricing.mjs";
import {commercialPublicationEnabled,calculateTaxDisplay} from "../lib/commercial-publication.mjs";
export const config={path:"/__cpit-preview/diagnostics"};
const origin="https://deploy-preview-2--cassidyprimeit.netlify.app",site="c7120a3e-b3fa-410d-ab11-636ce83b9a88";
const respond=(data,status=200)=>Response.json(data,{status,headers:{"cache-control":"no-store","x-robots-tag":"noindex, nofollow, noarchive","x-content-type-options":"nosniff","x-frame-options":"DENY","referrer-policy":"no-referrer"}});
function memory(){
 const records=new Map();let version=0;
 return {async get(key){return structuredClone(records.get(key)?.data??null)},async getWithMetadata(key){return structuredClone(records.get(key)??null)},async set(key,value,options){const previous=records.get(key);if(previous?options?.onlyIfMatch!==previous.etag:options?.onlyIfNew!==true)return {modified:false};records.set(key,{data:JSON.parse(value),etag:String(++version)});return {modified:true}},size:()=>records.size};
}
const ensure=(v)=>{if(!v)throw Error("Synthetic assertion failed")};
async function tickets(){
 const store=memory(),clients=memory(),audit=memory(),id="CPT-SYNTHETIC",email="fixture@example.test",payload={title:"Synthetic issue"},ticket={id,email,name:"Synthetic",created:"2026-12-17T00:00:00Z",status:"new"};
 ensure((await ticketCreate(store,{...ticket},payload,"fixed")).ok);
 ensure((await ticketCreate(store,{...ticket},payload,"fixed")).replay);
 ensure(!(await ticketCreate(store,{...ticket},{title:"Different"},"fixed")).ok);
 const record=await store.getWithMetadata(id),next={...record.data,status:"resolved"};
 ensure(await ticketCommit(store,next,record.etag,{who:"synthetic",action:"ticket.resolved"}));
 ensure(!(await ticketCommit(store,{...record.data,status:"closed"},record.etag,{who:"synthetic",action:"ticket.closed"})));
 const saved=await store.get(id);await reconcileTicket(clients,audit,saved);await reconcileTicket(clients,audit,saved);
 ensure((await clients.get(email)).tickets.length===1&&audit.size()===2);
}
async function staff(){
 const store=memory();
 const results=await Promise.all([1,2].map(()=>provisionInitialAdmin(store,{name:"Synthetic",email:"admin@example.test"})));
 ensure(results.filter(r=>r.ok).length===1);const record=await store.get("staff/registry-v1");ensure(Object.keys(record.accounts).length===1&&record.bootstrapUsed===true);
 // Never return temporary credentials, account identifiers, or registry contents.
}
async function ai(){
 const env={OPENAI_MODEL:"synthetic-model",AI_MONTHLY_REQUEST_CAP:"10",AI_DAILY_REQUEST_CAP:"5",AI_MONTHLY_BUDGET_CENTS:"2000",CPIT_AI_INPUT_MICROS_PER_MILLION:"1000000",CPIT_AI_OUTPUT_MICROS_PER_MILLION:"5000000",CPIT_AI_PRICE_REVIEW_DATE:"2026-12-17",AI_METERING_ENABLED:"true"},p=inspectAIProductionPolicy(env);
 ensure(!productionAIEnabled(env));const store=memory(),a={key:"synthetic",network:"synthetic",limit:2,name:"Synthetic"},now=new Date("2026-12-17T00:00:00Z"),one=await reserve(store,a,100,now,p),two=await reserve(store,a,100,now,p);ensure(one.ok&&two.ok&&!(await reserve(store,a,100,now,p)).ok);
 await releaseAllowance(store,one);await releaseAllowance(store,one);ensure((await status(store,a,now)).remaining===1);
 await recordProviderUsage(store,two,p.model,{input_tokens:10,output_tokens:2},p);await recordProviderUsage(store,two,p.model,{input_tokens:10,output_tokens:2},p);
 ensure((await store.get(two.key)).providerUsage.responses===1);
}
async function payment(){
 const cid="a".repeat(24),mid="b".repeat(24),id="c".repeat(24),actor={id:"e".repeat(32),role:"admin"},now=new Date("2026-12-17T00:00:00Z"),merchant={merchantId:"10000100",merchantKey:"synthetic",passphrase:"synthetic"},account={company:{id:cid},member:{id:mid}},fixture={environment:"synthetic",registry:{companies:{[cid]:{id:cid,suspended:false}},members:{[mid]:{companyId:cid,role:"billing",revoked:false,expires:"2027-01-01T00:00:00Z"}},orders:{[id]:{id,companyId:cid,kind:"credits",credits:50,currency:"ZAR",amountCents:5000,state:"quoted",created:now.toISOString()}}}};
 const args={fixture,merchant,account,id,now,mode:"checkout"},started=await rehearseLivePayment(args);ensure(started.ok&&started.action==="https://synthetic.invalid/checkout");ensure(!(await rehearseLivePayment({...args,fixture:started.fixture})).ok);
 const str=paramString(Object.entries({merchant_id:merchant.merchantId,m_payment_id:id,pf_payment_id:"123",payment_status:"COMPLETE",amount_gross:"50.00"})),notice={...args,fixture:started.fixture,mode:"notification",raw:str+"&signature="+signature(str,merchant.passphrase),sourceVerified:true,serverVerified:true};ensure(!(await rehearseLivePayment({...notice,sourceVerified:false})).ok);const paid=await rehearseLivePayment(notice);ensure(paid.ok&&paid.fixture.registry.orders[id].state==="live_paid");
 const review={id,verified:true,reference:"123",amountCents:5000,statementReference:"STMT-001"},r={...args,fixture:paid.fixture,mode:"reconcile",actor,review};ensure(!(await rehearseLivePayment({...r,actor:{...actor,role:"commercial"}})).ok);const done=await rehearseLivePayment(r);ensure(done.ok&&done.fixture.registry.orders[id].state==="confirmed");ensure((await rehearseLivePayment({...r,fixture:done.fixture})).replay);ensure((await rehearseLivePayment({...notice,fixture:done.fixture})).replay);
 ensure(!productionPaymentEnabled(new Request("https://www.cassidyprimeit.co.za/"),{CONTEXT:"production",SITE_ID:"same",CPIT_PRODUCTION_SITE_ID:"same",CPIT_LIVE_PAYMENTS_ENABLED:"true"}));
}
async function prices(){ensure(estimateSupport("remote",15).amountCents===32500&&estimateSupport("onsite",75).amountCents===127500);ensure(calculateTaxDisplay(65000,{status:"registered",rateBasisPoints:1500}).totalCents===74750&&!commercialPublicationEnabled());}
export default async function handler(req,context){
 const url=new URL(req.url);
 // Trusted Netlify context, exact preview alias, unexpired platform team session. Never consult incoming identity headers.
 if(req.method!=="GET"||url.origin!==origin||url.pathname!==config.path||url.search||context?.site?.id!==site||context?.deploy?.context!=="deploy-preview"||typeof context?.deploy?.id!=="string"||!context?.user?.id||!(new Date(context.user.expiresAt).getTime()>Date.now()))return respond({error:"Not found."},404);
 const checks=[];for(const [name,run] of [["Ticket replay, CAS and CRM",tickets],["Initial staff provisioning race",staff],["AI allowance and usage replay",ai],["Synthetic payment and reconciliation replay",payment],["Pricing and commercial lock",prices]]){try{await run();checks.push({name,passed:true})}catch{checks.push({name,passed:false})}}
 const ok=checks.every(c=>c.passed);return respond({ok,mode:"fixed in-memory synthetic fixtures",deployId:context.deploy.id,node:process.versions.node,checks},ok?200:500);
}
