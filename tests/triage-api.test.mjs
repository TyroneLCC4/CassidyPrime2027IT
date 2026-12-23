import {registerHooks} from "node:module";
import test from "node:test";
import assert from "node:assert/strict";
// Any accidental attempt to open real storage or use global fetch fails.
registerHooks({resolve(specifier,context,next){if(specifier==="@netlify/blobs")return {url:"data:text/javascript,export const getStore=()=>{throw Error('External store forbidden in test')}",shortCircuit:true};return next(specifier,context)}});
const {default:api}=await import("../netlify/functions/api.mjs");
const {handleTriage}=await import("../netlify/lib/triage-service.mjs");
const meter=await import("../netlify/lib/ai-meter.mjs");
const commercial=await import("../netlify/lib/ai-commercial.mjs");
const payfast=await import("../netlify/lib/payfast.mjs");
const {inspectAIProductionPolicy,productionAIEnabled}=await import("../netlify/lib/production-ai-policy.mjs");
const {commercialPublicationEnabled}=await import("../netlify/lib/commercial-publication.mjs");
const {serviceQuoteVersion}=await import("../netlify/lib/service-quote.mjs");
const origin="https://preview.example.invalid",messages=[{role:"user",content:"Synthetic Outlook sync problem"}];
const env={OPENAI_MODEL:"synthetic-model",AI_MONTHLY_REQUEST_CAP:"100",AI_DAILY_REQUEST_CAP:"100",AI_MONTHLY_BUDGET_CENTS:"2000",CPIT_AI_INPUT_MICROS_PER_MILLION:"1000000",CPIT_AI_OUTPUT_MICROS_PER_MILLION:"5000000",CPIT_AI_PRICE_REVIEW_DATE:"2026-12-17",AI_METERING_ENABLED:"true",AI_COMMERCIAL_ENABLED:"true",SESSION_SECRET:"synthetic-secret-for-tests-only"};
const policy=inspectAIProductionPolicy(env);
class MemoryStore{
 constructor(){this.map=new Map();this.etag=0}
 async get(k){return structuredClone(this.map.get(k)?.data??null)}
 async getWithMetadata(k){return structuredClone(this.map.get(k)??null)}
 async set(k,v,o={}){const old=this.map.get(k);if(old?o.onlyIfMatch!==old.etag:o.onlyIfNew!==true)return {modified:false};this.map.set(k,{data:JSON.parse(v),etag:String(++this.etag)});return {modified:true}}
}
async function withEnv(values,fn){
 const old=Object.fromEntries(Object.keys(values).map(k=>[k,process.env[k]]));
 try{for(const [k,v] of Object.entries(values)){if(v===undefined)delete process.env[k];else process.env[k]=v}return await fn()}
 finally{for(const [k,v] of Object.entries(old)){if(v===undefined)delete process.env[k];else process.env[k]=v}}
}
const request=(m=messages,headers={})=>new Request(origin+"/api/triage",{method:"POST",headers:{"content-type":"application/json",origin,...headers},body:JSON.stringify({messages:m})});
const fixture=(store,sendProvider,extra={})=>({enabled:true,providerKey:"synthetic-not-a-real-key",readPolicy:()=>policy,openStore:()=>store,sendProvider,...extra});
const syntheticReply=()=>Response.json({output:[{content:[{type:"output_text",text:JSON.stringify({reply:"SYNTHETIC: Does webmail work?",status:"in_progress",category:"Microsoft 365 & Exchange",summary:"Synthetic",ticket_title:"Synthetic issue",ticket_description:"Synthetic only",handoff_reason:"",offer_ticket:true})}]}],usage:{input_tokens:200,output_tokens:100}});
test("Actual public API remains locked even with synthetic configuration and cannot open external transport",async()=>withEnv(env,async()=>{
 const oldFetch=globalThis.fetch;let networkCalls=0;
 globalThis.fetch=async()=>{networkCalls++;throw Error("External network forbidden")};
 try{
 assert.equal(productionAIEnabled(process.env),false);assert.equal(commercialPublicationEnabled(),false);
 for(const [path,method] of [["triage","POST"],["ai/access","GET"],["ai/account","GET"],["ai/account/accept-quote","POST"],["ai/account/checkout","POST"],["staff/ai-passes","POST"],["staff/commercial","POST"],["admin/ai-commercial","POST"],["payfast/itn","POST"]]){
  const res=await api(new Request("https://www.cassidyprimeit.co.za/api/"+path,{method,headers:{origin:"https://www.cassidyprimeit.co.za","content-type":"application/json"},...(method==="POST"?{body:"{}"}:{})}));
  assert.equal(res.status,503);assert.equal(res.headers.get("cache-control"),"no-store");assert.equal((await res.json()).error,"Production candidate is not activated.");
 }
 assert.equal(networkCalls,0);
 }finally{globalThis.fetch=oldFetch}
}));
test("Triage service uses synthetic provider and preserves safe response contract",async()=>{
 const store=new MemoryStore();let calls=0;
 const deps=fixture(store,async(url,options)=>{calls++;assert.equal(url,"https://api.openai.com/v1/responses");const data=JSON.parse(options.body);assert.equal(data.store,false);assert.equal(data.model,policy.model);assert.match(data.instructions,/Candidate low-risk/);assert.equal(data.text.format.strict,true);return syntheticReply()});
 let res=await handleTriage(request(),deps);assert.equal(res.status,200);let data=await res.json();assert.match(data.reply,/SYNTHETIC/);assert.equal(data.ticketTitle,"Synthetic issue");assert.equal(data.suggestedPriority,"P3");assert.equal(data.remaining,4);assert.equal(calls,1);
 const account=await meter.access(store,request());assert.equal((await meter.status(store,account)).remaining,4);
 res=await handleTriage(request(),{...deps,sendProvider:async()=>Response.json({error:{code:"invalid_issuer",message:"private provider details"}},{status:401})});assert.equal(res.status,502);data=await res.json();assert.equal(data.code,"AI_AUTH");assert.doesNotMatch(JSON.stringify(data),/private provider details/);
 for(const malformed of [null,{output:{}},{output:[null,{content:[null]}]}]){
  res=await handleTriage(request(),{...deps,sendProvider:async()=>Response.json(malformed)});assert.equal(res.status,502);
 }
 assert.equal((await meter.status(store,account)).remaining,4);
 res=await handleTriage(request(),{...deps,sendProvider:async()=>{throw Error("synthetic timeout")}});assert.equal(res.status,502);assert.equal((await meter.status(store,account)).remaining,4);
 assert.equal((await handleTriage(request(),{...deps,providerKey:""})).status,503);
 assert.equal((await handleTriage(request(messages,{origin:"https://other.invalid"}),deps)).status,403);
 assert.equal((await handleTriage(request([]),deps)).status,400);
 assert.equal((await handleTriage(request([{role:"assistant",content:"No new user message"}]),deps)).status,400);
 assert.equal(calls,1);
});
test("Synthetic quota concurrency, pass lifecycle and hard caps",async()=>{
 const store=new MemoryStore(),now=new Date("2026-12-14T12:00:00Z");
 const pass=await meter.issue(store,"session",now);
 assert.equal(pass.expires,"2027-01-01T00:00:00.000Z");
 assert.ok(await meter.validateToken(store,pass.token,now));
 assert.ok(!JSON.stringify([...store.map]).includes(pass.token));
 assert.equal(await meter.validateToken(store,pass.token,new Date(pass.expires)),null);
 assert.equal(await meter.validateToken(store,pass.token.slice(0,-1)+"z",now),null);
 const account={key:"test",name:"Synthetic",limit:5},p={monthly:2,daily:2,budget:100};
 const results=await Promise.all(Array.from({length:6},()=>meter.reserve(store,account,10,now,p)));
 assert.equal(results.filter(x=>x.ok).length,2);assert.equal(results.filter(x=>x.code==="AI_BUDGET").length,4);
 await meter.releaseAllowance(store,results.find(x=>x.ok));assert.equal((await meter.status(store,account,now)).remaining,4);
 assert.equal((await meter.reserve(store,account,10,now,p)).code,"AI_BUDGET");
 assert.equal(await meter.revoke(store,pass.id),true);assert.equal(await meter.validateToken(store,pass.token,now),null);
 assert.equal((await meter.reserve(new MemoryStore(),account,101,now,p)).code,"AI_BUDGET");
});
test("Free allowance, account status and disabled service gate use actual metering logic",async()=>{
 const store=new MemoryStore();let calls=0;const deps=fixture(store,async()=>{calls++;return syntheticReply()});
 for(let i=0;i<5;i++)assert.equal((await handleTriage(request(),deps)).status,200);
 const blocked=await handleTriage(request(),deps);assert.equal(blocked.status,429);assert.equal((await blocked.json()).code,"AI_ALLOWANCE");assert.equal(calls,5);
 assert.equal((await meter.status(store,await meter.access(store,request()))).remaining,0);
 assert.equal((await handleTriage(request(),{...deps,enabled:false})).status,503);assert.equal(calls,5);
 assert.equal(meter.originOK(request(messages,{origin:"https://other.invalid"})),false);
 assert.equal((await handleTriage(request(messages,{cookie:"cpt_ai_access=invalid"}),deps)).status,401);
});
const now=new Date("2026-12-17T10:00:00Z");
const cookie=x=>({cookie:"cpt_ai_access="+x.token});
const access=(store,x)=>meter.access(store,new Request(origin,{headers:cookie(x)}),now);
const create=async(store,name,plan)=>(await commercial.createCompany(store,{name,plan,actor:"synthetic-admin"},meter.plans,now)).company;
const member=(store,company,role)=>commercial.issueMember(store,{companyId:company.id,label:"Synthetic "+role,role,actor:"synthetic-admin"},now);
test("Company credit ledger preserves shared pool, roles, isolation, price floor, revocation and replay protection",async()=>withEnv(env,async()=>{
 const store=new MemoryStore(),A=await create(store,"Synthetic Company A","essential"),B=await create(store,"Synthetic Company B","standalone");
 const a=await member(store,A,"billing"),a2=await member(store,A,"support"),b=await member(store,B,"billing");
 const aa=await access(store,a),aa2=await access(store,a2),bb=await access(store,b);
 assert.equal(aa.limit,150);assert.equal(aa.key,aa2.key);
 assert.ok(!JSON.stringify([...store.map]).includes(a.token.split(".")[2]));
 assert.equal((await commercial.requestCredits(store,aa2,{credits:20},now)).ok,false);
 const r=await commercial.requestCredits(store,aa,{credits:20},now);assert.ok(r.ok);const id=r.order.id;
 assert.equal((await commercial.clientView(store,bb)).orders.length,0);assert.equal((await commercial.clientView(store,aa2)).orders.length,0);
 const payment={id,reference:"SYNTH001",verified:true,actor:"synthetic-admin"};
 assert.equal((await commercial.confirmOrder(store,payment,now)).ok,false);
 assert.equal((await commercial.quoteOrder(store,{id,credits:20,amountCents:1500},now)).ok,false);
 assert.ok((await commercial.quoteOrder(store,{id,credits:20,amountCents:5000},now)).ok);
 assert.equal((await commercial.confirmOrder(store,{...payment,verified:false},now)).ok,false);
 const attempts=await Promise.all([commercial.confirmOrder(store,payment,now),commercial.confirmOrder(store,payment,now)]);
 assert.equal(attempts.filter(x=>x.ok).length,1);
 assert.equal((await access(store,a)).limit,170);assert.equal((await access(store,a2)).limit,170);assert.equal((await access(store,b)).limit,100);
 const reservation=await meter.reserve(store,await access(store,a),10,now,policy);assert.ok(reservation.ok);
 await meter.recordProviderUsage(store,reservation,policy.model,{input_tokens:200,output_tokens:100},policy);
 assert.equal((await meter.status(store,await access(store,a2),now)).remaining,169);
 let report=await commercial.adminView(store,now);assert.equal(report.revenueCents,5000);assert.equal(report.contributionCents,null);
 assert.equal((await meter.report(store,now)).providerUsage.inputTokens,200);
 assert.ok((await commercial.recordCost(store,{period:report.period,amountCents:300,reference:"SYNTHCOST",verified:true})).ok);
 report=await commercial.adminView(store,now);assert.equal(report.contributionCents,4700);
 assert.ok((await commercial.revokeMember(store,{id:a2.id})).ok);assert.equal(await access(store,a2),null);
 assert.ok((await commercial.setCompany(store,{id:A.id,suspended:true})).ok);assert.equal(await access(store,a),null);
 await withEnv({AI_COMMERCIAL_ENABLED:undefined},async()=>assert.equal(await access(store,b),null));
}));
test("PAYG quote acceptance, isolated PayFast configuration, signed notification and verified fulfilment",async()=>withEnv({...env,PAYFAST_SANDBOX_ENABLED:"true",PAYFAST_ISOLATED_SANDBOX:"true",PAYFAST_SANDBOX_ORIGIN:"https://payment-testing--cassidyprimeit-sandbox.netlify.app",PAYFAST_SANDBOX_MERCHANT_ID:"10000100",PAYFAST_SANDBOX_MERCHANT_KEY:"synthetic-merchant-key",PAYFAST_SANDBOX_PASSPHRASE:"SYNTHETIC pass phrase!",CONTEXT:"branch-deploy"},async()=>{
 const store=new MemoryStore(),company=await create(store,"Synthetic PAYG","payg"),a=await member(store,company,"billing"),who=await access(store,a);assert.equal(who.limit,0);
 const requestService=async()=>{const r=await commercial.requestService(store,who,{serviceType:"remote",summary:"Synthetic remote assistance"},now);assert.ok(r.ok);return r.order};
 const one=await requestService(),two=await requestService();
 assert.equal((await commercial.quoteOrder(store,{id:one.id,credits:10,amountCents:5000},now)).ok,false);
 for(const o of [one,two]){
  const q=await commercial.quoteService(store,{id:o.id,amountCents:12500,scope:"Synthetic service scope"},now);assert.ok(q.ok);
  assert.equal((await commercial.beginSandbox(store,who,{id:o.id},now)).ok,false);
  assert.ok((await commercial.acceptServiceQuote(store,who,{id:o.id,version:serviceQuoteVersion(q.order),accepted:true},now)).ok);
 }
 const host=process.env.PAYFAST_SANDBOX_ORIGIN,conf=payfast.config(new Request(host));assert.ok(conf);
 assert.equal(payfast.config(new Request("https://www.cassidyprimeit.co.za")),null);
 await withEnv({CONTEXT:"deploy-preview"},async()=>assert.equal(payfast.config(new Request(host)),null));
 await withEnv({PAYFAST_ISOLATED_SANDBOX:"false"},async()=>assert.equal(payfast.config(new Request(host)),null));
 const pending=await commercial.beginSandbox(store,who,{id:one.id},now);assert.ok(pending.ok);
 const checkout=payfast.checkout(conf,pending.order);assert.equal(checkout.action,"https://sandbox.payfast.co.za/eng/process");assert.equal(checkout.fields.amount,"125.00");assert.equal(checkout.fields.m_payment_id,one.id);assert.ok(!JSON.stringify(checkout).includes(conf.passphrase));
 const body=payfast.paramString([["m_payment_id",one.id],["pf_payment_id","123456"],["payment_status","COMPLETE"],["amount_gross","125.00"],["merchant_id",conf.merchantId]]),signed=body+"&signature="+payfast.signature(body,conf.passphrase);
 const notice=payfast.parseNotification(signed,conf);assert.equal(notice.amountCents,12500);assert.equal(payfast.parseNotification(signed.replace("125.00","1.00"),conf),null);assert.equal(payfast.parseNotification(signed+"&merchant_id=10000100",conf),null);
 const notification=new Request(host,{headers:{"x-nf-client-connection-ip":"192.0.2.1"}});
 assert.equal(await payfast.sourceValid(notification,async()=>[{address:"192.0.2.2"}]),false);assert.equal(await payfast.sourceValid(notification,async()=>[{address:"192.0.2.1"}]),true);
 assert.equal(await payfast.serverValid(notice.str,async(url,opts)=>{assert.equal(url,"https://sandbox.payfast.co.za/eng/query/validate");assert.equal(opts.body,body);return new Response("VALID")}),true);
 assert.equal(await payfast.serverValid(notice.str,async()=>new Response("INVALID")),false);
 assert.equal((await commercial.completeSandbox(store,{...notice,amountCents:1})).ok,false);assert.ok((await commercial.completeSandbox(store,notice)).ok);assert.ok((await commercial.completeSandbox(store,notice)).ok);assert.equal((await commercial.completeSandbox(store,{...notice,reference:"222"})).ok,false);
 let report=await commercial.adminView(store,now);assert.equal(report.revenueCents,0);assert.equal(report.orders.find(o=>o.id===one.id).state,"sandbox_paid");
 assert.equal((await commercial.confirmOrder(store,{id:one.id,reference:"TESTPAY",verified:true,amountCents:12500},now)).ok,false);
 assert.equal((await commercial.fulfilService(store,{id:one.id,fulfilment:"scheduled"})).ok,false);
 assert.ok((await commercial.confirmOrder(store,{id:two.id,reference:"SYNTH-REAL-MANUAL",verified:true,amountCents:12500},now)).ok);
 assert.ok((await commercial.fulfilService(store,{id:two.id,fulfilment:"scheduled"})).ok);assert.ok((await commercial.fulfilService(store,{id:two.id,fulfilment:"completed"})).ok);
 report=await commercial.adminView(store,now);assert.equal(report.serviceReceiptsCents,12500);assert.equal(report.creditReceiptsCents,0);assert.equal((await access(store,a)).limit,0);
}));
