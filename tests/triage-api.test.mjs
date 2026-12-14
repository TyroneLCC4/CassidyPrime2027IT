import { registerHooks } from "node:module";
import test from "node:test";
import assert from "node:assert/strict";
// Completely in-memory fake Blobs; never connect to Netlify or OpenAI.
registerHooks({resolve(specifier,context,next){if(specifier==="@netlify/blobs")return {url:"data:text/javascript,export const getStore=()=>globalThis.fakeStore",shortCircuit:true};return next(specifier,context)}});
const map=new Map();
let etag=0;
globalThis.fakeStore={
 get:async k=>map.has(k)?structuredClone(map.get(k).data):null,
 getWithMetadata:async k=>map.has(k)?structuredClone(map.get(k)):null,
 setJSON:async(k,v)=>map.set(k,{data:structuredClone(v),etag:String(++etag)}),
 set:async(k,v,o={})=>{const old=map.get(k);if(o.onlyIfNew&&old||o.onlyIfMatch&&old?.etag!==o.onlyIfMatch)return {modified:false};map.set(k,{data:JSON.parse(v),etag:String(++etag)});return {modified:true}}
};
const {default:api}=await import("../netlify/functions/api.mjs");
const origin="https://preview.example.invalid";
function request(messages,headers={}){return new Request(origin+"/api/triage",{method:"POST",headers:{"content-type":"application/json",origin,...headers},body:JSON.stringify({messages})})}
const messages=[{role:"user",content:"Synthetic Outlook sync problem"}];
test("triage uses safe synthetic provider and preserves response contract",async()=>{
 process.env.AI_METERING_ENABLED="true";
 process.env.OPENAI_API_KEY="synthetic-not-a-real-key";
 globalThis.fetch=async(url,options)=>{assert.equal(url,"https://api.openai.com/v1/responses");const data=JSON.parse(options.body);assert.equal(data.store,false);assert.equal(data.model,"gpt-6.1-terra");assert.match(data.instructions,/Candidate low-risk/);return Response.json({output:[{content:[{type:"output_text",text:JSON.stringify({reply:"SYNTHETIC: Does webmail work?",status:"in_progress",category:"Microsoft 365 & Exchange",summary:"Synthetic",ticket_title:"Synthetic issue",ticket_description:"Synthetic only",handoff_reason:"",offer_ticket:true})}]}]})};
 let res=await api(request(messages));assert.equal(res.status,200);let data=await res.json();assert.match(data.reply,/SYNTHETIC/);assert.equal(data.ticketTitle,"Synthetic issue");assert.equal(data.suggestedPriority,"P3");
 globalThis.fetch=async()=>Response.json({error:{code:"invalid_issuer",message:"private provider details"}},{status:401});
 res=await api(request(messages));assert.equal(res.status,502);data=await res.json();assert.equal(data.code,"AI_AUTH");assert.doesNotMatch(JSON.stringify(data),/private provider details/);
 delete process.env.OPENAI_API_KEY;
 res=await api(request(messages));assert.equal(res.status,503);
 res=await api(request(messages,{origin:"https://other.example.invalid"}));assert.equal(res.status,403);
 // Rate limiting writes only to fake in-memory map. Existing ticket paths were never invoked.
});

const meter=await import("../netlify/lib/ai-meter.mjs");
test("synthetic quota concurrency, pass lifecycle and hard caps",async()=>{
 map.clear();
 const store=globalThis.fakeStore,now=new Date("2026-12-14T12:00:00Z");
 const pass=await meter.issue(store,"session",now);
 assert.equal(pass.expires,"2027-01-01T00:00:00.000Z");
 assert.ok(await meter.validateToken(store,pass.token,now));
 assert.ok(!JSON.stringify([...map]).includes(pass.token));
 assert.equal(await meter.validateToken(store,pass.token,new Date(pass.expires)),null);
 assert.equal(await meter.validateToken(store,pass.token.slice(0,-1)+"z",now),null);
 const account={key:"test",name:"Synthetic",limit:5};
 const policy={monthly:2,daily:2,budget:100};
 const results=await Promise.all(Array.from({length:6},()=>meter.reserve(store,account,10,now,policy)));
 assert.equal(results.filter(x=>x.ok).length,2);
 assert.equal(results.filter(x=>x.code==="AI_BUDGET").length,4);
 await meter.releaseAllowance(store,results.find(x=>x.ok));
 assert.equal((await meter.status(store,account,now)).remaining,4);
 assert.equal((await meter.reserve(store,account,10,now,policy)).code,"AI_BUDGET");
 assert.equal(await meter.revoke(store,pass.id),true);
 assert.equal(await meter.validateToken(store,pass.token,now),null);
 map.clear();
 assert.equal((await meter.reserve(store,account,101,now,policy)).code,"AI_BUDGET");
});
test("free limit, status, disabled gate and protected pass routes",async()=>{
 map.clear();process.env.AI_METERING_ENABLED="true";process.env.OPENAI_API_KEY="synthetic";
 let calls=0;globalThis.fetch=async()=>{calls++;return Response.json({output:[{content:[{type:"output_text",text:JSON.stringify({reply:"SYNTHETIC test",status:"in_progress"})}]}]})};
 for(let i=0;i<5;i++)assert.equal((await api(request(messages))).status,200);
 const blocked=await api(request(messages));assert.equal(blocked.status,429);assert.equal((await blocked.json()).code,"AI_ALLOWANCE");assert.equal(calls,5);
 const status=await api(new Request(origin+"/api/ai/access"));assert.equal((await status.json()).remaining,0);
 assert.equal((await api(new Request(origin+"/api/admin/ai-passes",{method:"POST",headers:{origin},body:JSON.stringify({plan:"managed"})}))).status,401);
 assert.equal((await api(new Request(origin+"/api/ai/access",{method:"POST",headers:{origin:"https://other.example.invalid"},body:"{}"}))).status,403);
 delete process.env.AI_METERING_ENABLED;
 assert.equal((await api(request(messages))).status,503);assert.equal(calls,5);
});

const commercial=await import("../netlify/lib/ai-commercial.mjs");
const {createHmac}=await import("node:crypto");
function authCookie(){const payload=Buffer.from(JSON.stringify({email:"synthetic-admin@example.invalid",exp:Date.now()+60000})).toString("base64url");return "cpt_s="+payload+"."+createHmac("sha256",process.env.SESSION_SECRET).update(payload).digest("base64url")}
function call(path,method="GET",body,headers={}){return api(new Request(origin+"/api/"+path,{method,headers:{origin,"content-type":"application/json",...headers},...(body?{body:JSON.stringify(body)}:{})}))}
test("synthetic company account and credit ledger: shared pool, roles, isolation, replay protection",async()=>{
 map.clear();process.env.AI_METERING_ENABLED="true";process.env.AI_COMMERCIAL_ENABLED="true";process.env.SESSION_SECRET="synthetic-secret-for-tests-only";
 const admin={cookie:authCookie()};
 assert.equal((await call("admin/ai-commercial","GET",null,admin)).status,403);
 process.env.AI_COMMERCIAL_ADMIN_EMAILS="synthetic-admin@example.invalid";
 const manage=async b=>{const r=await call("admin/ai-commercial","POST",b,admin);return {status:r.status,...await r.json()}};
 assert.equal((await call("admin/ai-commercial")).status,401);
 assert.equal((await call("admin/ai-commercial","POST",{action:"company",name:"Fake",plan:"essential"},{...admin,origin:"https://other.invalid"})).status,403);
 const A=(await manage({action:"company",name:"SYNTHETIC Company A",plan:"essential"})).company,B=(await manage({action:"company",name:"SYNTHETIC Company B",plan:"standalone"})).company;
 const a=await manage({action:"member",companyId:A.id,label:"SYNTHETIC billing",role:"billing"}),a2=await manage({action:"member",companyId:A.id,label:"SYNTHETIC support",role:"support"}),b=await manage({action:"member",companyId:B.id,label:"SYNTHETIC other",role:"billing"});
 const cookie=x=>({cookie:"cpt_ai_access="+x.token});
 assert.equal((await call("ai/access","POST",{token:a.token})).status,200);
 assert.ok(!JSON.stringify([...map]).includes(a.token));assert.ok(!JSON.stringify([...map]).includes(a.token.split(".")[2]));
 const account=async x=>(await (await call("ai/account","GET",null,cookie(x))).json());
 assert.equal((await account(a)).allowance.limit,150);
 assert.equal((await call("ai/account/request","POST",{credits:20},cookie(a2))).status,400);
 const r=await call("ai/account/request","POST",{credits:20},cookie(a));assert.equal(r.status,201);const order=(await r.json()).order;
 assert.equal((await account(b)).orders.length,0);assert.equal((await account(a2)).orders.length,0);
 assert.equal((await manage({action:"confirm",id:order.id,reference:"SYNTH001",verified:true})).status,400);
 assert.equal((await manage({action:"quote",id:order.id,credits:20,amountCents:1500})).status,200);
 assert.equal((await manage({action:"confirm",id:order.id,reference:"SYNTH001",verified:false})).status,400);
 const attempts=await Promise.all([manage({action:"confirm",id:order.id,reference:"SYNTH001",verified:true}),manage({action:"confirm",id:order.id,reference:"SYNTH001",verified:true})]);
 assert.equal(attempts.filter(x=>x.status===200).length,1);
 assert.equal((await account(a)).allowance.limit,170);assert.equal((await account(a2)).allowance.limit,170);assert.equal((await account(b)).allowance.limit,100);
 const aa=await meter.access(globalThis.fakeStore,new Request(origin,{headers:cookie(a)})),aa2=await meter.access(globalThis.fakeStore,new Request(origin,{headers:cookie(a2)}));
 assert.equal(aa.key,aa2.key);
 const reservation=await meter.reserve(globalThis.fakeStore,aa,10);assert.ok(reservation.ok);
 await meter.recordProviderUsage(globalThis.fakeStore,reservation,"gpt-6.1-terra",{input_tokens:200,output_tokens:100});
 assert.equal((await account(a2)).allowance.remaining,169);
 const report=await (await call("admin/ai-commercial","GET",null,admin)).json();
 assert.equal(report.revenueCents,1500);assert.equal(report.contributionCents,null);assert.equal(report.usage.providerUsage.inputTokens,200);
 assert.equal((await manage({action:"cost",period:report.period,amountCents:300,reference:"SYNTHCOST",verified:true})).status,200);
 assert.equal((await (await call("admin/ai-commercial","GET",null,admin)).json()).contributionCents,1200);
 assert.equal((await manage({action:"revoke",id:a2.id})).status,200);assert.equal((await call("ai/account","GET",null,cookie(a2))).status,401);
 await manage({action:"companyState",id:A.id,suspended:true});assert.equal((await call("ai/account","GET",null,cookie(a))).status,401);
 delete process.env.AI_COMMERCIAL_ENABLED;assert.equal((await call("ai/account","GET",null,cookie(b))).status,503);
});

const payfast=await import("../netlify/lib/payfast.mjs");
test("synthetic PAYG orders, quote access, sandbox verification and fulfilment",async()=>{
 map.clear();process.env.AI_METERING_ENABLED="true";process.env.AI_COMMERCIAL_ENABLED="true";process.env.AI_COMMERCIAL_ADMIN_EMAILS="synthetic-admin@example.invalid";process.env.SESSION_SECRET="synthetic-secret-for-tests-only";
 const store=globalThis.fakeStore,admin={cookie:authCookie()},manage=async b=>{const r=await call("admin/ai-commercial","POST",b,admin);return {status:r.status,...await r.json()}};
 const company=(await manage({action:"company",name:"SYNTHETIC PAYG",plan:"payg"})).company;
 const a=await manage({action:"member",companyId:company.id,label:"Synthetic billing",role:"billing"}),user={cookie:"cpt_ai_access="+a.token};
 const who=await meter.access(store,new Request(origin,{headers:user}));assert.equal(who.limit,0);
 const requestService=async()=>{const r=await call("ai/account/service","POST",{serviceType:"remote",summary:"SYNTHETIC remote assistance"},user);assert.equal(r.status,201);return (await r.json()).order};
 const one=await requestService(),two=await requestService();
 assert.equal((await manage({action:"quote",id:one.id,credits:10,amountCents:1000})).status,400);
 for(const o of [one,two])assert.equal((await manage({action:"quoteService",id:o.id,amountCents:12500,scope:"SYNTHETIC service scope"})).status,200);
 assert.equal((await call("ai/account/checkout","POST",{id:one.id},user)).status,503);
 process.env.PAYFAST_SANDBOX_ENABLED="true";process.env.PAYFAST_SANDBOX_ORIGIN="https://deploy-preview-1--cassidyprimeit.netlify.app";process.env.PAYFAST_SANDBOX_MERCHANT_ID="10000100";process.env.PAYFAST_SANDBOX_MERCHANT_KEY="synthetic-merchant-key";process.env.PAYFAST_SANDBOX_PASSPHRASE="SYNTHETIC pass phrase!";
 const host=process.env.PAYFAST_SANDBOX_ORIGIN,req=new Request(host+"/api/ai/account/checkout",{method:"POST",headers:{origin:host,"content-type":"application/json",...user},body:JSON.stringify({id:one.id})});
 const checked=await api(req);assert.equal(checked.status,200);const checkout=await checked.json();assert.equal(checkout.action,"https://sandbox.payfast.co.za/eng/process");assert.equal(checkout.fields.amount,"125.00");assert.equal(checkout.fields.m_payment_id,one.id);assert.ok(!JSON.stringify(checkout).includes(process.env.PAYFAST_SANDBOX_PASSPHRASE));
 const conf=payfast.config(new Request(host));assert.ok(conf);assert.equal(payfast.config(new Request("https://www.cassidyprimeit.co.za")),null);
 const entries=[["m_payment_id",one.id],["pf_payment_id","123456"],["payment_status","COMPLETE"],["amount_gross","125.00"],["merchant_id",conf.merchantId]];
 const body=payfast.paramString(entries),signed=body+"&signature="+payfast.signature(body,conf.passphrase);
 const notice=payfast.parseNotification(signed,conf);assert.equal(notice.amountCents,12500);assert.equal(payfast.parseNotification(signed.replace("125.00","1.00"),conf),null);assert.equal(payfast.parseNotification(signed+"&merchant_id=10000100",conf),null);
 assert.equal(await payfast.sourceValid(new Request(host,{headers:{"x-nf-client-connection-ip":"192.0.2.1"}}),async()=>[{address:"192.0.2.2"}]),false);
 assert.equal(await payfast.sourceValid(new Request(host,{headers:{"x-nf-client-connection-ip":"192.0.2.1"}}),async()=>[{address:"192.0.2.1"}]),true);
 assert.equal(await payfast.serverValid(notice.str,async(url,opts)=>{assert.equal(url,"https://sandbox.payfast.co.za/eng/query/validate");assert.equal(opts.body,body);return new Response("VALID")}),true);
 assert.equal(await payfast.serverValid(notice.str,async()=>new Response("INVALID")),false);
 assert.equal((await commercial.completeSandbox(store,{...notice,amountCents:1})).ok,false);
 assert.equal((await commercial.completeSandbox(store,notice)).ok,true);assert.equal((await commercial.completeSandbox(store,notice)).ok,true);
 assert.equal((await commercial.completeSandbox(store,{...notice,reference:"222"})).ok,false);
 let report=await commercial.adminView(store);assert.equal(report.revenueCents,0);assert.equal(report.orders.find(o=>o.id===one.id).state,"sandbox_paid");
 assert.equal((await manage({action:"confirm",id:one.id,reference:"TESTPAY",verified:true})).status,400);
 assert.equal((await manage({action:"fulfilService",id:one.id,fulfilment:"scheduled"})).status,400);
 assert.equal((await manage({action:"confirm",id:two.id,reference:"SYNTH-REAL-MANUAL",verified:true})).status,200);
 assert.equal((await manage({action:"fulfilService",id:two.id,fulfilment:"scheduled"})).status,200);
 assert.equal((await manage({action:"fulfilService",id:two.id,fulfilment:"completed"})).status,200);
 report=await commercial.adminView(store);assert.equal(report.serviceReceiptsCents,12500);assert.equal(report.creditReceiptsCents,0);
 assert.equal((await meter.access(store,new Request(origin,{headers:user}))).limit,0);
 delete process.env.PAYFAST_SANDBOX_ENABLED;delete process.env.PAYFAST_SANDBOX_PASSPHRASE;delete process.env.AI_COMMERCIAL_ENABLED;
});
