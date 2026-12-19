// Temporary isolated business workflow diagnostic. Never merge into production.
import {getDeployStore} from "@netlify/blobs";
import {randomUUID} from "node:crypto";
import {groups,runWorkflow} from "../lib/sandbox-workflows.mjs";
export const config={path:"/__cpit-sandbox/workflow-check"};
const site="97893ac0-7dc6-4304-be27-ab852a49e921";
const originFor=id=>"https://"+id+"--cassidyprimeit-sandbox.netlify.app";
const response=(data,status=200)=>Response.json(data,{status,headers:{"cache-control":"no-store","x-robots-tag":"noindex, nofollow, noarchive","x-content-type-options":"nosniff","x-frame-options":"DENY"}});
function allowed(req,ctx,now=Date.now()){
 const id=ctx?.deploy?.id;
 if(typeof id!=="string"||!/^[a-f0-9]{24}$/.test(id))return false;
 const url=new URL(req.url),origin=originFor(id);
 return req.method==="POST"&&url.origin===origin&&url.pathname===config.path&&!url.search&&req.headers.get("origin")===origin&&req.headers.get("x-cpit-isolation-test")==="workflow-v1"&&ctx?.site?.id===site&&["deploy-preview","branch-deploy"].includes(ctx?.deploy?.context)&&!!ctx?.user?.id&&new Date(ctx.user.expiresAt).getTime()>now;
}

export default async function handler(req,ctx){
 const group=req.headers.get("x-cpit-workflow");
 if(!allowed(req,ctx)||!Object.hasOwn(groups,group))return response({error:"Not found."},404);
 const id=ctx.deploy.id;
 try{
 const raw=getDeployStore({name:"cpit-workflows-v1",siteID:site,deployID:id,consistency:"strong"});
 const result=await runWorkflow(group,raw,"synthetic/"+randomUUID()+"/");
 return response({version:"workflow-v1",scope:"Sandbox deploy-scoped fixed synthetic business fixtures; no live providers or production records",deployId:id,group,...result},result.ok?200:500);
 }catch{return response({ok:false,group,error:"Workflow unavailable or failed."},500)}
}
