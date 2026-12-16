import {getStore} from "@netlify/blobs";
import {readFile,writeFile} from "node:fs/promises";
import {randomBytes} from "node:crypto";
import {encryptSnapshot,decryptSnapshot,restoreRehearsal} from "../netlify/lib/backup-rehearsal.mjs";
const names=["tickets","clients","audit","ratelimit","staff-sandbox-v1","ai-access-preview-v1"];
const [mode,file]=process.argv.slice(2);
const siteID=process.env.SANDBOX_SITE_ID,token=process.env.SANDBOX_NETLIFY_TOKEN;
const key=Buffer.from(process.env.SANDBOX_BACKUP_KEY||"","hex");
if(!["backup","restore"].includes(mode)||!file||!siteID||!token||key.length!==32||!/^([a-fA-F0-9]{64})$/.test(process.env.SANDBOX_BACKUP_KEY||""))throw Error("Require mode, file, sandbox site ID, token and 64-hex backup key.");
const response=await fetch("https://api.netlify.com/api/v1/sites/"+encodeURIComponent(siteID),{headers:{Authorization:"Bearer "+token},redirect:"error"});
if(!response.ok)throw Error("Cannot verify sandbox project.");
const site=await response.json();
if(site.id!==siteID||site.name!=="cassidyprimeit-sandbox")throw Error("Refusing non-sandbox project.");
const store=name=>getStore({name,siteID,token,consistency:"strong"});
const start=Date.now();
async function capture(){
 const records=[];let size=0;
 for(const name of names){
  const s=store(name);
  for await(const page of s.list({paginate:true})){
   for(const blob of page.blobs){
    const r=await s.getWithMetadata(blob.key,{type:"json",consistency:"strong"});
    if(!r||r.data===undefined)throw Error("Record changed or unavailable during capture");
    const entry={key:name+"/"+blob.key,data:{value:r.data,metadata:r.metadata??{},etag:r.etag??null}};
    size+=Buffer.byteLength(JSON.stringify(entry));if(size>50*1024*1024||records.length>=20000)throw Error("Backup size limit exceeded; no partial file written.");
    records.push(entry);
   }
  }
 }
 return records.sort((a,b)=>a.key.localeCompare(b.key));
}
if(mode==="backup"){
 if(process.env.SANDBOX_WRITES_PAUSED!=="YES")throw Error("Pause all sandbox writes and confirm before backup.");
 const first=await capture(),second=await capture();
 if(JSON.stringify(first)!==JSON.stringify(second))throw Error("Source changed during capture; retry during maintenance.");
 const snapshot=encryptSnapshot(first,key);
 await writeFile(file,JSON.stringify(snapshot),{flag:"wx",mode:0o600});
 console.log(JSON.stringify({records:first.length,stores:names,elapsedMs:Date.now()-start,checksum:snapshot.sha256}));
}else{
 const snapshot=JSON.parse(await readFile(file,"utf8")),records=decryptSnapshot(snapshot,key);
 for(const r of records){if(typeof r.key!=="string"||!names.includes(r.key.split("/")[0])||!r.key.includes("/")||!r.data||!Object.hasOwn(r.data,"value"))throw Error("Unexpected backup record");}
 const destination="dr-rehearsal-"+randomBytes(12).toString("hex");
 const result=await restoreRehearsal(snapshot,key,store(destination));
 console.log(JSON.stringify({destination,verified:result.verified,elapsedMs:Date.now()-start,activeStoresModified:false}));
}
