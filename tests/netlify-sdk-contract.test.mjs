import test from "node:test";
import assert from "node:assert/strict";
import {getStore} from "@netlify/blobs";
import {netlifyTicketPage} from "../netlify/lib/reconcile-adapter.mjs";
import {productionStoreName} from "../netlify/lib/production-policy.mjs";
test("installed Netlify SDK exposes required storage interface without network access",()=>{
 const store=getStore({name:productionStoreName("staff"),siteID:"00000000-0000-4000-8000-000000000000",token:"synthetic-not-a-real-token",consistency:"strong"});
 for(const method of ["get","getWithMetadata","set","list"])assert.equal(typeof store[method],"function");
 assert.equal(typeof netlifyTicketPage(store),"function");
});

test("installed SDK conditional writes use isolated mocked transport",async()=>{
 const requests=[];let status=200;
 const fetch=async(input,init)=>{const req=new Request(input,init);requests.push({method:req.method,headers:req.headers,url:req.url});if(req.url!=="https://synthetic.invalid/upload")return Response.json({url:"https://synthetic.invalid/upload"});return new Response(JSON.stringify({modified:status===200}),{status,headers:{"content-type":"application/json",etag:'"synthetic-v1"'}})};
 const store=getStore({name:"synthetic-contract",siteID:"00000000-0000-4000-8000-000000000000",token:"synthetic-not-a-real-token",consistency:"strong",fetch});
 const first=await store.set("fixture","{}",{onlyIfNew:true});assert.equal(first.modified,true);assert.equal(requests.find(r=>r.headers.get("if-none-match")==="*")?.headers.get("if-none-match"),"*");
 status=412;const second=await store.set("fixture","{}",{onlyIfMatch:'"synthetic-v1"'});assert.equal(second.modified,false);assert.equal(requests.find(r=>r.headers.has("if-match"))?.headers.get("if-match"),'"synthetic-v1"');
});

test("installed SDK and staff provisioning integrate against stateful isolated transport",async()=>{
 const {provisionInitialAdmin}=await import("../netlify/lib/staff.mjs");
 let record=null,version=0;
 const fetch=async(input,init)=>{
  const req=new Request(input,init);
  if(req.url==="https://synthetic.invalid/read")return record?new Response(record.body,{headers:{etag:record.etag,"content-type":"application/json"}}):new Response(null,{status:404});
  if(req.url==="https://synthetic.invalid/upload"){
   const body=await req.text();
   if(req.headers.get("if-none-match")==="*"&&record)return new Response(null,{status:412});
   if(req.headers.has("if-match")&&req.headers.get("if-match")!==record?.etag)return new Response(null,{status:412});
   record={body,etag:'"'+(++version)+'"'};
   return new Response(null,{status:200,headers:{etag:record.etag}});
  }
  if(req.method==="GET")return Response.json({url:"https://synthetic.invalid/read"});
  return Response.json({url:"https://synthetic.invalid/upload"});
 };
 const store=getStore({name:"synthetic-contract",siteID:"00000000-0000-4000-8000-000000000000",token:"synthetic-not-a-real-token",consistency:"strong",fetch});
 const results=await Promise.all([1,2].map(()=>provisionInitialAdmin(store,{name:"Synthetic",email:"admin@example.test"})));
 assert.equal(results.filter(r=>r.ok).length,1);
 const saved=await store.getWithMetadata("staff/registry-v1",{type:"json",consistency:"strong"});
 assert.equal(Object.keys(saved.data.accounts).length,1);
 assert.equal(saved.data.bootstrapUsed,true);
 assert.equal((await provisionInitialAdmin(store,{name:"Other",email:"other@example.test"})).ok,false);
});

test("production AI metering applies approved policy and idempotent allowance and usage under concurrent retries",async()=>{
 const {inspectAIProductionPolicy,productionAIEnabled}=await import("../netlify/lib/production-ai-policy.mjs"),meter=await import("../netlify/lib/ai-meter.mjs"),env={OPENAI_MODEL:"synthetic-model",AI_MONTHLY_REQUEST_CAP:"10",AI_DAILY_REQUEST_CAP:"5",AI_MONTHLY_BUDGET_CENTS:"2000",CPIT_AI_INPUT_MICROS_PER_MILLION:"1000000",CPIT_AI_OUTPUT_MICROS_PER_MILLION:"5000000",CPIT_AI_PRICE_REVIEW_DATE:"2026-12-17",AI_METERING_ENABLED:"true"},p=inspectAIProductionPolicy(env);
 assert.equal(productionAIEnabled(env),false);assert.throws(()=>inspectAIProductionPolicy({...env,AI_MONTHLY_BUDGET_CENTS:"2001"}));assert.throws(()=>inspectAIProductionPolicy({...env,OPENAI_MODEL:""}));
 let record=null,seq=0;const store={async getWithMetadata(){return structuredClone(record)},async get(){return structuredClone(record?.data??null)},async set(_,v,o){if(record?o.onlyIfMatch!==record.etag:!o.onlyIfNew)return {modified:false};record={data:JSON.parse(v),etag:String(++seq)};return {modified:true}}};
 const a={key:"synthetic",network:"synthetic",limit:2,name:"Synthetic"},now=new Date("2026-12-17T00:00:00Z"),r=await meter.reserve(store,a,100,now,p),second=await meter.reserve(store,a,100,now,p);assert.equal(r.ok,true);assert.equal(second.ok,true);assert.equal((await meter.reserve(store,a,100,now,p)).ok,false);
 await Promise.all([meter.releaseAllowance(store,r),meter.releaseAllowance(store,r)]);assert.equal((await meter.status(store,a,now)).remaining,1);assert.equal(record.data.reserved,200);await Promise.all([meter.recordProviderUsage(store,second,p.model,{input_tokens:10,output_tokens:2},p),meter.recordProviderUsage(store,second,p.model,{input_tokens:10,output_tokens:2},p)]);assert.equal(record.data.providerUsage.responses,1);assert.equal(record.data.providerUsage.estimatedMicros,20);await assert.rejects(meter.reserve(store,a,-1,now,p));
});

test("actual candidate HTTP handler and scheduled worker reject all execution before provider or store access",async()=>{const {default:handler}=await import("../netlify/functions/api.mjs"),{default:worker}=await import("../netlify/functions/reconcile.mjs");for(const [method,path] of [["POST","/api/triage"],["POST","/api/tickets"],["POST","/api/staff/login"],["GET","/api/ai/account"],["POST","/api/ai/account/checkout"],["POST","/api/payfast/itn"],["POST","/api/staff/commercial"]]){const r=await handler(new Request("https://www.cassidyprimeit.co.za"+path,{method,...(method==="POST"?{body:"{}"}:{})}));assert.equal(r.status,503);assert.equal(r.headers.get("cache-control"),"no-store");assert.equal((await r.json()).error,"Production candidate is not activated.");}assert.equal((await worker()).status,503);});
