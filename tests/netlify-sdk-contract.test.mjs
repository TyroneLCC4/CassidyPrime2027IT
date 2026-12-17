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
