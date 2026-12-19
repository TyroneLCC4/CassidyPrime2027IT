import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {groups,runWorkflow} from "../netlify/lib/sandbox-workflows.mjs";
import handler,{config} from "../netlify/functions/sandbox-workflow-check.mjs";
function mock(){
 const records=new Map();let version=0;
 const read=(key,options)=>{const record=records.get(key);if(!record)return null;return options?.type==="json"?JSON.parse(record.body):record.body};
 return {records,async get(k,o){return read(k,o)},async getWithMetadata(k,o){return records.has(k)?{data:read(k,o),etag:records.get(k).etag}:null},async set(k,v,o){const old=records.get(k);if(old?o?.onlyIfMatch!==old.etag:o?.onlyIfNew!==true)return {modified:false};records.set(k,{body:v,etag:String(++version)});return {modified:true}},async delete(k){records.delete(k)}};
}
for(const group of Object.keys(groups))test("Synthetic workflow "+group+" uses scoped storage and cleans up",async()=>{
 const store=mock();store.records.set("unrelated",{body:"untouched",etag:"0"});
 const result=await runWorkflow(group,store,"synthetic/"+randomUUID()+"/");
 assert.equal(result.ok,true,JSON.stringify(result));assert.equal(store.records.size,1);assert.equal(await store.get("unrelated"),"untouched");
});
test("Failed fixture cleans up touched keys and reports failure",async()=>{const store=mock(),get=store.get.bind(store);let fail=true;store.get=async(k,o)=>{if(fail&&o?.type==="json"){fail=false;throw Error("synthetic fault")}return get(k,o)};const result=await runWorkflow("tickets",store,"synthetic/"+randomUUID()+"/");assert.equal(result.ok,false);assert.equal(store.records.size,0);});
test("Hosted guard rejects unauthenticated, production and wrong group before storage",async()=>{
 const id="a".repeat(24),origin="https://"+id+"--cassidyprimeit-sandbox.netlify.app",ctx={site:{id:"97893ac0-7dc6-4304-be27-ab852a49e921"},deploy:{id,context:"deploy-preview"},user:{id:"synthetic",expiresAt:new Date(Date.now()+60000).toISOString()}};
 const req=(group="tickets")=>new Request(origin+config.path,{method:"POST",headers:{origin,"x-cpit-isolation-test":"workflow-v1","x-cpit-workflow":group}});
 for(const [request,context] of [[req(),{...ctx,user:null}],[req(),{...ctx,deploy:{...ctx.deploy,context:"production"}}],[req(),{...ctx,site:{id:"c7120a3e-b3fa-410d-ab11-636ce83b9a88"}}],[req("unknown"),ctx]])assert.equal((await handler(request,context)).status,404);
});