// Sandbox-only fixed synthetic workflows. Never activate customer APIs.
import {ticketCreate,ticketCommit,reconcileTicket} from "../lib/ticket-integrity.mjs";
import {provisionInitialAdmin} from "../lib/staff.mjs";
import {reserve,releaseAllowance,status,recordProviderUsage} from "../lib/ai-meter.mjs";
import {productionAIEnabled,inspectAIProductionPolicy} from "../lib/production-ai-policy.mjs";
import {rehearseLivePayment,productionPaymentEnabled} from "../lib/production-payment.mjs";
import {paramString,signature} from "../lib/payfast.mjs";
import {estimateSupport} from "../lib/pricing.mjs";
import {commercialPublicationEnabled,calculateTaxDisplay} from "../lib/commercial-publication.mjs";
import {login,session,logout,create,cookie} from "../lib/staff.mjs";
import {urgency,providerFailure} from "../lib/triage.mjs";
import {randomBytes} from "node:crypto";
import {sealBusinessBackup,openBusinessBackup,inspectBusinessRecords} from "../lib/production-backup.mjs";
const ensure=(v)=>{if(!v)throw Error("Synthetic assertion failed")};
async function tickets(open){
 const store=open('tickets'),clients=open('clients'),audit=open('audit'),id="CPT-SYNTHETIC",email="fixture@example.test",payload={title:"Synthetic issue"},ticket={id,email,name:"Synthetic",created:"2026-12-17T00:00:00Z",status:"new"};
 ensure((await ticketCreate(store,{...ticket},payload,"fixed")).ok);
 ensure((await ticketCreate(store,{...ticket},payload,"fixed")).replay);
 ensure(!(await ticketCreate(store,{...ticket},{title:"Different"},"fixed")).ok);
 const record=await store.getWithMetadata(id,{type:'json'}),next={...record.data,status:"resolved"};
 ensure(await ticketCommit(store,next,record.etag,{who:"synthetic",action:"ticket.resolved"}));
 ensure(!(await ticketCommit(store,{...record.data,status:"closed"},record.etag,{who:"synthetic",action:"ticket.closed"})));
 const saved=await store.get(id,{type:'json'});await reconcileTicket(clients,audit,saved);await reconcileTicket(clients,audit,saved);
 ensure((await clients.get(email,{type:'json'})).tickets.length===1&&audit.keys().length===2);
 const resolved=await store.getWithMetadata(id,{type:'json'});ensure(resolved.data.status==='resolved');ensure(await ticketCommit(store,{...resolved.data,status:'closed'},resolved.etag,{who:'synthetic',action:'ticket.closed'}));const closed=await store.get(id,{type:'json'});ensure(closed.status==='closed');await reconcileTicket(clients,audit,closed);ensure(audit.keys().length===3);
}
async function staff(open){
 const store=open('staff');
 const results=await Promise.all([1,2].map(()=>provisionInitialAdmin(store,{name:"Synthetic",email:"admin@example.test"})));
 ensure(results.filter(r=>r.ok).length===1);const record=await store.get("staff/registry-v1",{type:"json"});ensure(Object.keys(record.accounts).length===1&&record.bootstrapUsed===true);
 const winner=results.find(x=>x.ok),credentials={email:'admin@example.test',password:winner.temporary};ensure(!(await login(store,{...credentials,password:'invalid'},'synthetic-only')).ok);const signed=await login(store,credentials,'synthetic-only');ensure(signed.ok&&signed.account.mustChange);const req=new Request('https://synthetic.invalid/',{headers:{cookie:cookie(signed.token).split(';')[0]}});const me=await session(store,req);ensure(me?.role==='admin'&&me.mustChange);ensure(!(await create(store,{name:'Synthetic Engineer',email:'engineer@example.test',role:'engineer'},me)).ok);ensure((await logout(store,req)).ok&&await session(store,req)===null);
}
async function ai(open){
 const env={OPENAI_MODEL:"synthetic-model",AI_MONTHLY_REQUEST_CAP:"10",AI_DAILY_REQUEST_CAP:"5",AI_MONTHLY_BUDGET_CENTS:"2000",CPIT_AI_INPUT_MICROS_PER_MILLION:"1000000",CPIT_AI_OUTPUT_MICROS_PER_MILLION:"5000000",CPIT_AI_PRICE_REVIEW_DATE:"2026-12-17",AI_METERING_ENABLED:"true"},p=inspectAIProductionPolicy(env);
 ensure(!productionAIEnabled(env));const store=open('ai'),a={key:"synthetic",network:"synthetic",limit:2,name:"Synthetic"},now=new Date("2026-12-17T00:00:00Z"),one=await reserve(store,a,100,now,p),two=await reserve(store,a,100,now,p);ensure(one.ok&&two.ok&&!(await reserve(store,a,100,now,p)).ok);
 await releaseAllowance(store,one);await releaseAllowance(store,one);ensure((await status(store,a,now)).remaining===1);
 await recordProviderUsage(store,two,p.model,{input_tokens:10,output_tokens:2},p);await recordProviderUsage(store,two,p.model,{input_tokens:10,output_tokens:2},p);
 ensure((await store.get(two.key,{type:'json'})).providerUsage.responses===1);ensure(urgency('escalate','Cybersecurity & EDR')==='P2'&&providerFailure(429,'insufficient_quota')==='AI_QUOTA');
}
async function payment(open){
 const cid="a".repeat(24),mid="b".repeat(24),id="c".repeat(24),actor={id:"e".repeat(32),role:"admin"},now=new Date("2026-12-17T00:00:00Z"),merchant={merchantId:"10000100",merchantKey:"synthetic",passphrase:"synthetic"},account={company:{id:cid},member:{id:mid}},fixture={environment:"synthetic",registry:{companies:{[cid]:{id:cid,suspended:false}},members:{[mid]:{companyId:cid,role:"billing",revoked:false,expires:"2027-01-01T00:00:00Z"}},orders:{[id]:{id,companyId:cid,kind:"credits",credits:50,currency:"ZAR",amountCents:5000,state:"quoted",created:now.toISOString()}}}};
 const store=open('payment');async function persist(value){const old=await store.getWithMetadata('fixture',{type:'json'});ensure((await store.set('fixture',JSON.stringify(value),old?{onlyIfMatch:old.etag}:{onlyIfNew:true})).modified===true);return await store.get('fixture',{type:'json'});}
 const args={fixture:await persist(fixture),merchant,account,id,now,mode:"checkout"},started=await rehearseLivePayment(args);ensure(started.ok&&started.action==="https://synthetic.invalid/checkout");ensure(!(await rehearseLivePayment({...args,fixture:await persist(started.fixture)})).ok);
 const str=paramString(Object.entries({merchant_id:merchant.merchantId,m_payment_id:id,pf_payment_id:"123",payment_status:"COMPLETE",amount_gross:"50.00"})),notice={...args,fixture:await store.get('fixture',{type:'json'}),mode:"notification",raw:str+"&signature="+signature(str,merchant.passphrase),sourceVerified:true,serverVerified:true};ensure(!(await rehearseLivePayment({...notice,sourceVerified:false})).ok);const paid=await rehearseLivePayment(notice);ensure(paid.ok&&paid.fixture.registry.orders[id].state==="live_paid");
 const review={id,verified:true,reference:"123",amountCents:5000,statementReference:"STMT-001"},r={...args,fixture:await persist(paid.fixture),mode:"reconcile",actor,review};ensure(!(await rehearseLivePayment({...r,actor:{...actor,role:"commercial"}})).ok);const done=await rehearseLivePayment(r);ensure(done.ok&&done.fixture.registry.orders[id].state==="confirmed");ensure((await rehearseLivePayment({...r,fixture:await persist(done.fixture)})).replay);ensure((await rehearseLivePayment({...notice,fixture:await store.get('fixture',{type:'json'})})).replay);
 ensure((await store.get('fixture',{type:'json'})).registry.orders[id].state==='confirmed');ensure(!productionPaymentEnabled(new Request("https://www.cassidyprimeit.co.za/"),{CONTEXT:"production",SITE_ID:"same",CPIT_PRODUCTION_SITE_ID:"same",CPIT_LIVE_PAYMENTS_ENABLED:"true"}));
}
async function prices(){ensure(estimateSupport("remote",15).amountCents===32500&&estimateSupport("onsite",75).amountCents===127500);ensure(calculateTaxDisplay(65000,{status:"registered",rateBasisPoints:1500}).totalCents===74750&&!commercialPublicationEnabled());}

async function recovery(open){
 const source=open('backup-source'),target=open('backup-target'),records=[{store:'tickets',key:'CPT-SYNTHETIC',data:{status:'closed',synthetic:true}},{store:'clients',key:'fixture@example.test',data:{tickets:['CPT-SYNTHETIC']}},{store:'audit',key:'synthetic-event',data:{action:'ticket.closed'}}],site='97893ac0-7dc6-4304-be27-ab852a49e921',secret=randomBytes(32);
 for(const r of records)ensure((await source.set(r.store+'/'+r.key,JSON.stringify(r.data),{onlyIfNew:true})).modified===true);
 const read=await Promise.all(records.map(async r=>({...r,data:await source.get(r.store+'/'+r.key,{type:'json'})})));
 const envelope=sealBusinessBackup(read,site,secret),decoded=openBusinessBackup(envelope,site,secret);
 for(const r of decoded.records)ensure((await target.set(r.store+'/'+r.key,JSON.stringify(r.data),{onlyIfNew:true})).modified===true);
 const restored=await Promise.all(records.map(async r=>({...r,data:await target.get(r.store+'/'+r.key,{type:'json'})})));
 ensure(JSON.stringify(inspectBusinessRecords(restored))===JSON.stringify(decoded.manifest));
 let refused=false;try{openBusinessBackup({...envelope,sha256:'0'.repeat(64)},site,secret)}catch{refused=true}ensure(refused);
}
export const groups=Object.freeze({tickets,staff,ai,payment,recovery,pricing:prices});
export async function runWorkflow(group,raw,prefix){
 if(!Object.hasOwn(groups,group)||!/^synthetic\/[a-f0-9-]{36}\/$/.test(prefix))throw Error('Invalid fixture scope');
 const keys=new Set(),scopes=new Map();let ops=0;
 const tick=()=>{if(++ops>180)throw Error('Operation limit')};
 const open=name=>{if(!/^[a-z-]+$/.test(name))throw Error('Scope');if(scopes.has(name))return scopes.get(name);const own=new Set();
 const path=k=>{if(typeof k!=='string'||!k||k.length>512)throw Error('Key');return prefix+name+'/'+k};
 const adapter={async get(k,o){tick();return raw.get(path(k),o)},async getWithMetadata(k,o){tick();return raw.getWithMetadata(path(k),o)},async set(k,v,o){tick();const p=path(k);if(keys.size>=32&&!keys.has(p))throw Error('Record limit');keys.add(p);const result=await raw.set(p,v,o);if(result?.modified===true)own.add(k);return result},keys:()=>[...own]};scopes.set(name,adapter);return adapter};
 const checks=[];try{await groups[group](open);checks.push({name:group+' business assertions',passed:true})}catch{checks.push({name:group+' business assertions',passed:false})}
 const cleanup=await Promise.allSettled([...keys].map(async k=>{await raw.delete(k);return await raw.get(k,{consistency:'strong'})===null}));
 checks.push({name:'Run-scoped synthetic cleanup',passed:cleanup.every(x=>x.status==='fulfilled'&&x.value===true)});
 return {ok:checks.every(c=>c.passed),checks,recordsTouched:keys.size,operations:ops};
}
