// Restricted local operator transport. Never exposed over HTTP.
import {readFile,open as openFile} from "node:fs/promises";
import {timingSafeEqual} from "node:crypto";
import {executeProductionOperator,preflightProductionOperator} from "../netlify/lib/production-operator.mjs";
import {sealOperatorDelivery} from "../netlify/lib/operator-delivery.mjs";
const RELEASE_APPROVED=false;
async function main(){
 // This guard precedes argument parsing, secrets, files and network.
 if(!RELEASE_APPROVED)throw Error("Production operator transport is not authorized.");
 const [mode,requestFile,manifestFile,output,...extra]=process.argv.slice(2);
 if(!["execute","retrieve"].includes(mode)||!requestFile||!manifestFile||!output||extra.length)throw Error("Invalid operator arguments");
 const siteId=process.env.CPIT_PRODUCTION_SITE_ID,token=process.env.CPIT_OPERATOR_NETLIFY_TOKEN,receipt=process.env.CPIT_OPERATOR_RECEIPT_KEY,delivery=process.env.CPIT_OPERATOR_DELIVERY_KEY;
 if(!siteId||!token||!/^[a-f0-9]{64}$/i.test(receipt||"")||!/^[a-f0-9]{64}$/i.test(delivery||""))throw Error("Missing operator configuration");
 const receiptKey=Buffer.from(receipt,"hex"),deliveryKey=Buffer.from(delivery,"hex");
 if(timingSafeEqual(receiptKey,deliveryKey))throw Error("Receipt and delivery keys must be independent");
 const {payload,approvals}=JSON.parse(await readFile(requestFile,"utf8")),manifest=JSON.parse(await readFile(manifestFile,"utf8"));
 if(!preflightProductionOperator({payload,approvals,manifest,expectedSiteId:siteId}).ok)throw Error("Authorization preflight rejected");
 // Check actual site identity with Netlify before opening a store.
 const response=await fetch("https://api.netlify.com/api/v1/sites/"+encodeURIComponent(siteId),{headers:{Authorization:"Bearer "+token},redirect:"error",signal:AbortSignal.timeout(15000)});
 if(!response.ok)throw Error("Site identity verification failed");
 const site=await response.json();
 if(site.id!==siteId||site.name!=="cassidyprimeit"||site.custom_domain!=="www.cassidyprimeit.co.za")throw Error("Unexpected production site");
 // Reserve a new output before the transaction. A failed/partial output must
 // never be reused; retrieve the existing receipt into a fresh file.
 const file=await openFile(output,"wx",0o600);
 try{
 const {getStore}=await import("@netlify/blobs");
 const result=await executeProductionOperator({req:new Request("https://www.cassidyprimeit.co.za/"),env:{CONTEXT:"production",SITE_ID:site.id,CPIT_PRODUCTION_SITE_ID:siteId},open:options=>getStore({...options,siteID:site.id,token}),manifest,payload,approvals,receiptKey,mode});
 if(!result.ok)throw Error("Operator transaction rejected");
 await file.writeFile(JSON.stringify(sealOperatorDelivery(result.temporary,siteId,payload.nonce,deliveryKey)));
 await file.sync();
 }finally{await file.close()}
 console.log("Encrypted operator delivery written.");
}
try{await main()}catch{console.error("Production operator stopped. No credential is printed. Check authorization and recover a committed receipt into a new file if needed.");process.exitCode=1}
