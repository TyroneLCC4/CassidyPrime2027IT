import {createCipheriv,createDecipheriv,randomBytes,createHash} from "node:crypto";
// Initial migration scope is explicitly limited to legacy production business records.
const stores=["tickets","clients","audit"],maxRecords=20000,maxBytes=50*1024*1024;
const hash=v=>createHash("sha256").update(JSON.stringify(v)).digest("hex");
function identity(siteId){if(typeof siteId!=="string"||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(siteId))throw Error("Invalid source site identity");return siteId}
function key(k){if(!Buffer.isBuffer(k)||k.length!==32)throw Error("Require dedicated backup key");return k}
function validate(records){
 if(!Array.isArray(records)||records.length>maxRecords)throw Error("Invalid backup record count");
 const seen=new Set();
 for(const r of records){
 if(!r||Object.keys(r).sort().join(",")!=="data,key,store"||!stores.includes(r.store)||typeof r.key!=="string"||!r.key||r.key.length>1024||!r.data||typeof r.data!=="object"||Array.isArray(r.data))throw Error("Invalid or excluded backup record");
 if(r.store==="tickets"&&!r.key.startsWith("CPT-"))throw Error("Unexpected ticket key");
 const id=JSON.stringify([r.store,r.key]);if(seen.has(id))throw Error("Duplicate backup record");seen.add(id);
 }
 const sorted=[...records].sort((a,b)=>a.store<b.store?-1:a.store>b.store?1:a.key<b.key?-1:a.key>b.key?1:0);
 if(Buffer.byteLength(JSON.stringify(sorted))>maxBytes)throw Error("Backup exceeds size limit");
 return sorted;
}
function summary(records){return Object.fromEntries(stores.map(s=>[s,{count:records.filter(r=>r.store===s).length,sha256:hash(records.filter(r=>r.store===s))}]))}
export function inspectBusinessRecords(records){return summary(validate(records))}
export function sealBusinessBackup(records,siteId,k){
 const ordered=validate(records),source=identity(siteId),iv=randomBytes(12),c=createCipheriv("aes-256-gcm",key(k),iv);
 c.setAAD(Buffer.from("cpit/production/business-backup/v1:"+source));
 const bytes=Buffer.from(JSON.stringify({version:1,siteId:source,records:ordered,manifest:summary(ordered)})),ciphertext=Buffer.concat([c.update(bytes),c.final()]);
 return {version:1,siteId:source,iv:iv.toString("hex"),tag:c.getAuthTag().toString("hex"),ciphertext:ciphertext.toString("base64"),sha256:createHash("sha256").update(ciphertext).digest("hex")};
}
export function openBusinessBackup(e,expectedSiteId,k){
 const source=identity(expectedSiteId);
 if(!e||e.version!==1||e.siteId!==source||!/^[a-f0-9]{24}$/.test(e.iv)||!/^[a-f0-9]{32}$/.test(e.tag)||typeof e.ciphertext!=="string"||e.ciphertext.length>Math.ceil((maxBytes+4096)*4/3)+4)throw Error("Invalid backup envelope");
 const bytes=Buffer.from(e.ciphertext,"base64");
 if(createHash("sha256").update(bytes).digest("hex")!==e.sha256)throw Error("Backup checksum mismatch");
 const d=createDecipheriv("aes-256-gcm",key(k),Buffer.from(e.iv,"hex"));d.setAAD(Buffer.from("cpit/production/business-backup/v1:"+source));d.setAuthTag(Buffer.from(e.tag,"hex"));
 const p=JSON.parse(Buffer.concat([d.update(bytes),d.final()]).toString("utf8")),records=validate(p.records);
 if(p.version!==1||p.siteId!==source||JSON.stringify(p.manifest)!==JSON.stringify(summary(records)))throw Error("Backup manifest mismatch");
 return {records,manifest:p.manifest};
}
// Offline in-memory restore only; no externally supplied destination or SDK.
export function rehearseBusinessRestore(envelope,siteId,k){
 const {records,manifest}=openBusinessBackup(envelope,siteId,k),target=new Map();
 for(const r of records){const id=JSON.stringify([r.store,r.key]);if(target.has(id))throw Error("Restore collision");target.set(id,structuredClone(r));}
 const verified=inspectBusinessRecords([...target.values()]);
 if(JSON.stringify(verified)!==JSON.stringify(manifest))throw Error("Restore verification failed");
 return {verified,productionWrites:0,environment:"synthetic-memory"};
}
