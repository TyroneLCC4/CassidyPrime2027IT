// Synthetic offline rehearsal only. No network imports or production credentials.
import {readFile,writeFile} from "node:fs/promises";
import {rehearseFinalAdminRecovery} from "../netlify/lib/staff.mjs";
import {decryptSnapshot,encryptSnapshot} from "../netlify/lib/backup-rehearsal.mjs";
const [input,output,id,incident,first,second]=process.argv.slice(2),key=process.env.CPIT_REHEARSAL_KEY;
if(!input||!output||!id||!incident||!first||!second||first===second||!/^[a-f0-9]{64}$/i.test(key||""))throw Error("Require synthetic encrypted snapshot, new output, target, incident, distinct approvers and separate key");
const k=Buffer.from(key,"hex"),records=decryptSnapshot(JSON.parse(await readFile(input,"utf8")),k),source=records.find(r=>r.key==="staff/registry-v1");
if(!source?.data?.accounts?.[id])throw Error("Synthetic target missing");
let record={data:structuredClone(source.data),etag:"1"};
const store={get:async()=>structuredClone(record.data),getWithMetadata:async()=>structuredClone(record),set:async(_,v,o)=>{if(o.onlyIfMatch!==record.etag)return {modified:false};record={data:JSON.parse(v),etag:"2"};return {modified:true}}};
const r=await rehearseFinalAdminRecovery(store,{environment:"synthetic-rehearsal",id,expectedVersion:source.data.accounts[id].version,incident,approvers:[first,second]});
if(!r.ok)throw Error(r.error);
await writeFile(output,JSON.stringify(encryptSnapshot([{key:"staff/registry-v1",data:record.data},{key:"operator/temporary",data:{temporary:r.temporary}}],k)),{flag:"wx",mode:0o600});
console.log("Synthetic recovery rehearsal completed. No production access or authorization.");
