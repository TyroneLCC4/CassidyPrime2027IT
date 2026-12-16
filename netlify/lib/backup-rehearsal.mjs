import {createCipheriv,createDecipheriv,randomBytes,createHash} from "node:crypto";
const aad=Buffer.from("cassidy-prime-it/sandbox-backup/v1");
function key(k){if(!Buffer.isBuffer(k)||k.length!==32)throw Error("Require a separate 32-byte backup key");return k}
export function encryptSnapshot(records,k){
 const payload=Buffer.from(JSON.stringify({version:1,environment:"sandbox",records}));
 const iv=randomBytes(12),c=createCipheriv("aes-256-gcm",key(k),iv);c.setAAD(aad);
 const ciphertext=Buffer.concat([c.update(payload),c.final()]);
 return {version:1,iv:iv.toString("base64"),tag:c.getAuthTag().toString("base64"),ciphertext:ciphertext.toString("base64"),sha256:createHash("sha256").update(ciphertext).digest("hex")};
}
export function decryptSnapshot(snapshot,k){
 if(snapshot.version!==1)throw Error("Unsupported backup version");
 const ciphertext=Buffer.from(snapshot.ciphertext,"base64");
 if(createHash("sha256").update(ciphertext).digest("hex")!==snapshot.sha256)throw Error("Backup checksum mismatch");
 const d=createDecipheriv("aes-256-gcm",key(k),Buffer.from(snapshot.iv,"base64"));d.setAAD(aad);d.setAuthTag(Buffer.from(snapshot.tag,"base64"));
 const data=JSON.parse(Buffer.concat([d.update(ciphertext),d.final()]).toString("utf8"));
 if(data.version!==1||data.environment!=="sandbox"||!Array.isArray(data.records))throw Error("Invalid backup");
 return data.records;
}
export async function restoreRehearsal(snapshot,k,destination){
 const records=decryptSnapshot(snapshot,k),seen=new Set();
 for(const r of records){if(typeof r.key!=="string"||!r.key||seen.has(r.key)||!Object.hasOwn(r,"data"))throw Error("Invalid record");seen.add(r.key)}
 for(const r of records){const result=await destination.set(r.key,JSON.stringify(r.data),{onlyIfNew:true});if(result?.modified!==true)throw Error("Restore target must be empty; discard rehearsal target")}
 for(const r of records){const actual=await destination.get(r.key,{type:"json"});if(JSON.stringify(actual)!==JSON.stringify(r.data))throw Error("Restore verification failed")}
 return {verified:records.length};
}
