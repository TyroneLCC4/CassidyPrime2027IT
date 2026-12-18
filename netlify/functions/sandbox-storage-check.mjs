// Temporary isolated storage diagnostic; never merge into production.
import {getDeployStore} from "@netlify/blobs";
import {randomUUID} from "node:crypto";
export const config={path:"/__cpit-sandbox/storage-check"};
const site="97893ac0-7dc6-4304-be27-ab852a49e921";
const originFor=id=>"https://"+id+"--cassidyprimeit-sandbox.netlify.app";
const response=(data,status=200)=>Response.json(data,{status,headers:{"cache-control":"no-store","x-robots-tag":"noindex, nofollow, noarchive","x-content-type-options":"nosniff","x-frame-options":"DENY"}});
function allowed(req,ctx,now=Date.now()){
 const id=ctx?.deploy?.id;
 if(typeof id!=="string"||!/^[a-f0-9]{24}$/.test(id))return false;
 const url=new URL(req.url),origin=originFor(id);
 return req.method==="POST"&&url.origin===origin&&url.pathname===config.path&&!url.search&&req.headers.get("origin")===origin&&req.headers.get("x-cpit-isolation-test")==="synthetic-v1"&&ctx?.site?.id===site&&["deploy-preview","branch-deploy"].includes(ctx?.deploy?.context)&&!!ctx?.user?.id&&new Date(ctx.user.expiresAt).getTime()>now;
}
export default async function handler(req,ctx){
 if(!allowed(req,ctx))return response({error:"Not found."},404);
 // No caller-supplied keys, storage names, site IDs, tokens, or data.
 // Never open a site-wide store or contact AI/payment services.
 const checks=[],check=(name,passed)=>checks.push({name,passed:!!passed});
 const id=ctx.deploy.id,key="synthetic/"+randomUUID(),scope={name:"cpit-isolation-v1",siteID:site,deployID:id,consistency:"strong"};
 let store,created=false;
 try{
  const wrong={...ctx,site:{...ctx.site,id:"c7120a3e-b3fa-410d-ab11-636ce83b9a88"}};
  check("Production identity rejected before storage access",!allowed(req,wrong));
  check("Production deploy context rejected",!allowed(req,{...ctx,deploy:{...ctx.deploy,context:"production"}}));
  check("Missing authentication rejected",!allowed(req,{...ctx,user:null}));
  if(checks.some(c=>!c.passed))throw Error("boundary");
  store=getDeployStore(scope);
  check("Fresh synthetic key absent",await store.get(key)===null);
  if(checks.some(c=>!c.passed))throw Error("initial");
  const first=await store.set(key,JSON.stringify({synthetic:true,version:1}),{onlyIfNew:true});
  created=first.modified===true;check("Conditional creation",created);
  if(!created)throw Error("create");
  check("Duplicate creation rejected",(await store.set(key,"{}",{onlyIfNew:true})).modified===false);
  const record=await store.getWithMetadata(key,{type:"json",consistency:"strong"});
  check("Strong read and metadata",record?.data?.synthetic===true&&record.data.version===1&&typeof record.etag==="string");
  if(!checks.at(-1).passed)throw Error("read");
  const options={onlyIfMatch:record.etag};
  const race=await Promise.all([2,3].map(version=>store.set(key,JSON.stringify({synthetic:true,version}),options)));
  check("Concurrent conditional updates have one winner",race.filter(x=>x.modified===true).length===1&&race.filter(x=>x.modified===false).length===1);
  check("Stale update rejected",(await store.set(key,"{}",options)).modified===false);
  const saved=await store.get(key,{type:"json",consistency:"strong"});
  check("Winning synthetic value preserved",saved?.synthetic===true&&[2,3].includes(saved.version));
 }catch{check("Storage test completed without exception",false)}
 finally{
  if(created&&store){try{await store.delete(key);check("Own synthetic record removed",await store.get(key,{consistency:"strong"})===null)}catch{check("Own synthetic record removed",false)}}
 }
 const ok=checks.every(c=>c.passed)&&checks.some(c=>c.name==="Own synthetic record removed"&&c.passed);
 return response({ok,scope:"Sandbox deploy-scoped synthetic storage only; no site-wide or production storage access",deployId:id,checks},ok?200:500);
}
