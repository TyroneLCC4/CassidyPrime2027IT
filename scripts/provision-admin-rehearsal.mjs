// Offline provisioning package only: no Netlify access or production writes.
import {writeFile} from "node:fs/promises";
import {provisionInitialAdmin} from "../netlify/lib/staff.mjs";
import {encryptSnapshot} from "../netlify/lib/backup-rehearsal.mjs";
const [file]=process.argv.slice(2),name=process.env.CPIT_BOOTSTRAP_NAME,email=process.env.CPIT_BOOTSTRAP_EMAIL,key=process.env.CPIT_BOOTSTRAP_KEY;
if(!file||!name||!email||!/^[a-fA-F0-9]{64}$/.test(key||""))throw Error("Require output path, bootstrap name/email and separate 64-hex encryption key.");
let record=null;
const store={getWithMetadata:async()=>record,get:async()=>record?.data??null,set:async(k,v,o)=>{if(record||!o.onlyIfNew)return {modified:false};record={data:JSON.parse(v),etag:"1"};return {modified:true}}};
const r=await provisionInitialAdmin(store,{name,email});if(!r.ok)throw Error(r.error);
await writeFile(file,JSON.stringify(encryptSnapshot([{key:"staff/registry-v1",data:record.data},{key:"operator/temporary",data:{temporary:r.temporary}}],Buffer.from(key,"hex"))),{flag:"wx",mode:0o600});
console.log("Encrypted offline provisioning rehearsal created; no remote writes. Do not import into production.");
