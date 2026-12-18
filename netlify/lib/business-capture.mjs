import {inspectBusinessRecords} from "./production-backup.mjs";
const names=["tickets","clients","audit"],limit=20000,maxBytes=50*1024*1024;
// Read-only adapter. The caller must establish independently verified site provenance.
async function pass(open){
 const records=[],seen=new Set(),versions=[];let bytes=0,pages=0;
 for(const store of names){
 const reader=open({name:store,consistency:"strong"});
 for await(const page of reader.list({paginate:true})){
 if(++pages>20000||!Array.isArray(page.blobs))throw Error("Invalid capture pagination");
 for(const blob of page.blobs){
 const key=blob?.key,id=JSON.stringify([store,key]);
 if(typeof key!=="string"||!key||seen.has(id)||records.length>=limit)throw Error("Invalid or duplicate capture key");
 seen.add(id);
 const result=await reader.getWithMetadata(key,{type:"json",consistency:"strong"});
 if(!result||typeof result.etag!=="string"||!result.etag||!result.data||typeof result.data!=="object")throw Error("Record missing or changed during capture");
 const record={store,key,data:result.data};bytes+=Buffer.byteLength(JSON.stringify(record))+1;
 if(bytes>maxBytes)throw Error("Capture exceeds size limit");
 records.push(record);versions.push([id,result.etag]);
 }
 }
 }
 return {records,manifest:inspectBusinessRecords(records),versions:versions.sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0)};
}
export async function captureStableBusinessRecords(open,{writesPaused=false}={}){
 if(writesPaused!==true)throw Error("Approved write quiescence required");
 const first=await pass(open),second=await pass(open);
 if(JSON.stringify(first.manifest)!==JSON.stringify(second.manifest)||JSON.stringify(first.versions)!==JSON.stringify(second.versions))throw Error("Source changed between captures");
 return {records:second.records,manifest:second.manifest,passes:2};
}
