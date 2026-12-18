// Offline synthetic rehearsal only. No Netlify SDK, tokens or network.
import {readFile,open} from "node:fs/promises";
import {sealBusinessBackup,openBusinessBackup,rehearseBusinessRestore} from "../netlify/lib/production-backup.mjs";
import {captureStableBusinessRecords} from "../netlify/lib/business-capture.mjs";
import {assessLegacyCompatibility} from "../netlify/lib/legacy-compatibility.mjs";
const [input,output,...extra]=process.argv.slice(2),key=process.env.CPIT_SYNTHETIC_BACKUP_KEY,siteId="00000000-0000-4000-8000-000000000000";
try{
 if(!input||!output||extra.length||!/^[a-f0-9]{64}$/i.test(key||""))throw Error("Invalid rehearsal arguments");
 const fixture=JSON.parse(await readFile(input,"utf8"));
 if(fixture.environment!=="synthetic"||!Array.isArray(fixture.records))throw Error("Synthetic fixture required");
 const source=structuredClone(fixture.records);
 const captured=await captureStableBusinessRecords(({name})=>({async *list(){const rows=source.filter(r=>r.store===name);for(let i=0;i<rows.length;i+=2)yield {blobs:rows.slice(i,i+2).map(r=>({key:r.key}))}},async getWithMetadata(key){const row=source.find(r=>r.store===name&&r.key===key);return row?{data:structuredClone(row.data),etag:"synthetic-v1"}:null}}),{writesPaused:true});
 if(captured.records.length!==source.length)throw Error("Excluded fixture data");
 const compatibility=assessLegacyCompatibility(captured.records);
 if(!compatibility.compatible)throw Error("Legacy compatibility rejected");
 const k=Buffer.from(key,"hex"),envelope=sealBusinessBackup(captured.records,siteId,k);
 const restored=rehearseBusinessRestore(envelope,siteId,k);
 const file=await open(output,"wx",0o600);try{await file.writeFile(JSON.stringify(envelope));await file.sync()}finally{await file.close()}
 const saved=openBusinessBackup(JSON.parse(await readFile(output,"utf8")),siteId,k);
 if(JSON.stringify(saved.manifest)!==JSON.stringify(restored.verified))throw Error("Output verification failed");
 console.log(JSON.stringify({environment:"synthetic",passes:captured.passes,compatibility,restore:restored}));
}catch{console.error("Synthetic backup rehearsal stopped; no production operations performed.");process.exitCode=1}
