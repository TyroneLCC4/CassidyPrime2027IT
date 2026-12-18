const button=document.querySelector("#run"),status=document.querySelector("#status"),report=document.querySelector("#report");
const permitted=/^https:\/\/[a-f0-9]{24}--cassidyprimeit-sandbox\.netlify\.app$/.test(location.origin);
status.textContent=permitted?"Ready for one synthetic test.":"Blocked: use the immutable sandbox draft deployment URL.";
button.disabled=!permitted;
button.addEventListener("click",async()=>{
 if(!permitted)return;
 button.disabled=true;status.textContent="Running one bounded storage check.";
 try{
  const r=await fetch("/__cpit-sandbox/storage-check",{method:"POST",headers:{"x-cpit-isolation-test":"synthetic-v1"},credentials:"same-origin",redirect:"error",cache:"no-store"});
  if(new URL(r.url).origin!==location.origin)throw Error("origin");
  const d=await r.json();
  report.textContent=JSON.stringify({httpStatus:r.status,...d},null,2);
  status.textContent=r.ok&&d.ok===true?"Synthetic storage check passed.":"Check failed or was blocked. Do not retry until reviewed.";
 }catch{status.textContent="Diagnostic unavailable or blocked. Do not retry until reviewed."}
});