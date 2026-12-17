// Local synthetic fixture only. Never connects to a production store.
import {readFile,writeFile} from "node:fs/promises";
import {executeSignedOperatorRehearsal} from "../netlify/lib/staff.mjs";
import {decryptSnapshot,encryptSnapshot} from "../netlify/lib/backup-rehearsal.mjs";
const [requestFile,trustFile,input,output]=process.argv.slice(2),key=process.env.CPIT_REHEARSAL_KEY;
if(!requestFile||!trustFile||!input||!output||!/^[a-f0-9]{64}$/i.test(key||""))throw Error("Require request, independently trusted keys, synthetic snapshot, new output and rehearsal key");
const k=Buffer.from(key,"hex"),{payload,approvals}=JSON.parse(await readFile(requestFile,"utf8")),trust=JSON.parse(await readFile(trustFile,"utf8")),records=decryptSnapshot(JSON.parse(await readFile(input,"utf8")),k);
if(records.some(r=>r.key!=="staff/registry-v1")||records.length>1)throw Error("Require dedicated synthetic staff fixture");
let record=records.length?{data:structuredClone(records[0].data),etag:"1"}:null,seq=1;
const store={get:async()=>structuredClone(record?.data??null),getWithMetadata:async()=>structuredClone(record),set:async(_,v,o)=>{if(record?o.onlyIfMatch!==record.etag:!o.onlyIfNew)return {modified:false};record={data:JSON.parse(v),etag:String(++seq)};return {modified:true}}};
const r=await executeSignedOperatorRehearsal(store,payload,approvals,trust,"synthetic-rehearsal",k);
if(!r.ok)throw Error(r.error);
await writeFile(output,JSON.stringify(encryptSnapshot([{key:"staff/registry-v1",data:record.data},{key:"operator/temporary",data:{temporary:r.temporary}}],k)),{flag:"wx",mode:0o600});
console.log("Signed synthetic transaction completed. Production remains locked.");
