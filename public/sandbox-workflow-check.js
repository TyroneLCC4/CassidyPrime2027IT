const run=document.querySelector("#run"),status=document.querySelector("#status"),report=document.querySelector("#report");
const allowed=/^https:\/\/[a-f0-9]{24}--cassidyprimeit-sandbox\.netlify\.app$/.test(location.origin);
run.disabled=!allowed;status.textContent=allowed?"Ready for one synthetic workflow batch.":"Blocked: use the immutable sandbox draft deployment URL.";
const groups=["tickets","staff","ai","payment","recovery","pricing"];
run.addEventListener("click",async()=>{
 if(!allowed)return;run.disabled=true;const results=[];const deployId=location.hostname.split("--")[0];
 for(const group of groups){
  status.textContent="Checking "+group+"…";
  try{
   const r=await fetch("/__cpit-sandbox/workflow-check",{method:"POST",headers:{"x-cpit-isolation-test":"workflow-v1","x-cpit-workflow":group},credentials:"same-origin",redirect:"error",cache:"no-store"});
   if(new URL(r.url).origin!==location.origin)throw Error("Unexpected origin");
   const d=await r.json(),ok=r.ok&&d.ok===true&&d.group===group&&d.deployId===deployId&&d.version==="workflow-v1"&&Array.isArray(d.checks)&&d.checks.length===2&&d.checks.every(c=>c.passed===true);
   results.push({group,httpStatus:r.status,ok,checks:d.checks,recordsTouched:d.recordsTouched,operations:d.operations});
   if(!ok)break;
  }catch{results.push({group,ok:false,error:"Blocked or unavailable; no redirect followed"});break;}
 }
 const ok=results.length===groups.length&&results.every(r=>r.ok);
 report.textContent=JSON.stringify({version:"workflow-v1",scope:"Fixed synthetic deploy-scoped business fixtures",deployId,at:new Date().toISOString(),ok,results},null,2);
 status.textContent=ok?"All six workflow groups passed.":"Stopped on failure. Copy the report before retrying.";
});