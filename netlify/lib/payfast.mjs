import {BlockList,isIP} from "node:net";
import {createHash,timingSafeEqual} from "node:crypto";
import {lookup} from "node:dns/promises";
const HOST="https://sandbox.payfast.co.za";
export function config(req){
 const url=new URL(req.url),origin=process.env.PAYFAST_SANDBOX_ORIGIN;
 // Exact isolated branch hostname and explicit opt-in are mandatory; reject other contexts when supplied by the runtime.
 if(process.env.PAYFAST_SANDBOX_ENABLED!=="true"||(process.env.CONTEXT && process.env.CONTEXT!=="branch-deploy")||process.env.PAYFAST_ISOLATED_SANDBOX!=="true"||!origin||url.origin!==origin||origin!=="https://payment-testing--cassidyprimeit-sandbox.netlify.app")return null;
 const merchantId=process.env.PAYFAST_SANDBOX_MERCHANT_ID,merchantKey=process.env.PAYFAST_SANDBOX_MERCHANT_KEY,passphrase=process.env.PAYFAST_SANDBOX_PASSPHRASE;
 if(!/^\d{6,12}$/.test(merchantId||"")||!merchantKey||!passphrase)return null;
 return {origin,merchantId,merchantKey,passphrase};
}
const encode=s=>encodeURIComponent(String(s)).replace(/[!'()*~]/g,c=>"%"+c.charCodeAt(0).toString(16).toUpperCase()).replace(/%20/g,"+");
export const paramString=entries=>entries.map(([k,v])=>encode(k)+"="+encode(v)).join("&");
export const signature=(str,passphrase)=>createHash("md5").update(str+"&passphrase="+encode(passphrase)).digest("hex");
export function checkout(c,o){
 const amount=(o.amountCents/100).toFixed(2),fields={merchant_id:c.merchantId,merchant_key:c.merchantKey,return_url:c.origin+"/account.html?payment=returned",cancel_url:c.origin+"/account.html?payment=cancelled",notify_url:c.origin+"/api/payfast/itn",m_payment_id:o.id,amount,item_name:o.kind==="service"?"Cassidy Prime IT service (sandbox)":"Cassidy Prime IT credits (sandbox)"};
 return {sandbox:true,action:HOST+"/eng/process",fields:{...fields,signature:signature(paramString(Object.entries(fields)),c.passphrase)}};
}
export function parseNotification(raw,c,diagnostic=()=>{}){
 const reject=code=>{diagnostic(code);return null};
 if(typeof raw!=="string"||raw.length>16000)return reject("ITN_INVALID_PAYMENT_FIELDS");
 const entries=[...new URLSearchParams(raw)],keys=entries.map(([k])=>k);
 if(keys.length!==new Set(keys).size||keys.at(-1)!=="signature")return reject("ITN_INVALID_PAYMENT_FIELDS");
 const values=Object.fromEntries(entries),sig=values.signature;
 if(!/^[a-f0-9]{32}$/.test(sig||""))return reject("ITN_INVALID_SIGNATURE");
 const str=paramString(entries.slice(0,-1)),actual=signature(str,c.passphrase);
 if(!timingSafeEqual(Buffer.from(sig,"hex"),Buffer.from(actual,"hex")))return reject("ITN_INVALID_SIGNATURE");
 if(values.merchant_id!==c.merchantId||values.payment_status!=="COMPLETE"||!/^[a-f0-9]{24}$/.test(values.m_payment_id||"")||!/^\d{1,8}\.\d{2}$/.test(values.amount_gross||"")||!/^\d{1,30}$/.test(values.pf_payment_id||""))return reject("ITN_INVALID_PAYMENT_FIELDS");
 const [r,cent]=values.amount_gross.split(".");
 return {id:values.m_payment_id,reference:values.pf_payment_id,amountCents:Number(r)*100+Number(cent),str};
}
// Payfast documented ITN hosts and server ranges: https://developers.payfast.co.za/docs#ports-ips
const ITN_HOSTS=["www.payfast.co.za","sandbox.payfast.co.za","w1w.payfast.co.za","w2w.payfast.co.za"];
const allowedRanges=new BlockList();
for(const [ip,bits] of [["197.97.145.144",28],["41.74.179.192",27],["102.216.36.0",28],["102.216.36.128",28],["144.126.193.139",32]])allowedRanges.addSubnet(ip,bits,"ipv4");
export async function sourceValid(req,resolve=lookup,diagnostic=()=>{}){
 const raw=req.headers.get("x-nf-client-connection-ip");
 if(!raw){diagnostic("ITN_SOURCE_IP_MISSING");return false}
 const ip=raw.replace(/^::ffff:(?=\d)/i,"");
 if(!isIP(ip)){diagnostic("ITN_SOURCE_IP_INVALID");return false}
 if(isIP(ip)===4&&allowedRanges.check(ip,"ipv4"))return true;
 const results=await Promise.allSettled(ITN_HOSTS.map(async host=>resolve(host,{all:true})));
 if(results.some(r=>r.status==="fulfilled"&&r.value.some(a=>a.address===ip)))return true;
 if(results.some(r=>r.status==="rejected"))diagnostic("ITN_SOURCE_DNS_LOOKUP_FAILED");
 diagnostic("ITN_SOURCE_IP_NOT_ALLOWLISTED");return false;
}
export async function serverValid(str,fetcher=fetch){
 try{const r=await fetcher(HOST+"/eng/query/validate",{method:"POST",headers:{"content-type":"application/x-www-form-urlencoded"},body:str,redirect:"error",signal:AbortSignal.timeout(8000)});return r.ok&&(await r.text()).trim()==="VALID"}catch{return false}
}
