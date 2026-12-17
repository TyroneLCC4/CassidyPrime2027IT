import {productionIdentity} from "./production-policy.mjs";
import {lookup} from "node:dns/promises";
import {isIP,BlockList} from "node:net";
import {parseNotification,paramString,signature} from "./payfast.mjs";
const PAYMENTS_RELEASE_APPROVED=false;
export function productionPaymentEnabled(req,env){return PAYMENTS_RELEASE_APPROVED&&productionIdentity(req,env)&&env.CPIT_LIVE_PAYMENTS_ENABLED==="true"}
// No network or settlement occurs through this preflight.
export function inspectLiveNotification(raw,merchant,order){
 if(!merchant||!/^\d{6,12}$/.test(merchant.merchantId||"")||typeof merchant.passphrase!=="string"||!merchant.passphrase)return {ok:false};
 const n=parseNotification(raw,merchant);
 if(!n||!order||order.currency!=="ZAR"||order.id!==n.id||!Number.isSafeInteger(order.amountCents)||order.amountCents<500||order.amountCents!==n.amountCents||!["live_pending","live_paid"].includes(order.state)||order.state==="live_paid"&&order.liveReference!==n.reference)return {ok:false};
 return {ok:true,notice:n,executionAuthorized:false,required:["trusted-source","live-server-validation","atomic-settlement"]};
}

const LIVE_HOST="https://www.payfast.co.za";
const ranges=new BlockList();
for(const [ip,bits] of [["197.97.145.144",28],["41.74.179.192",27],["102.216.36.0",28],["102.216.36.128",28],["144.126.193.139",32]])ranges.addSubnet(ip,bits,"ipv4");
export async function verifyLiveSource(req,resolve=lookup){
 const ip=(req.headers.get("x-nf-client-connection-ip")||"").replace(/^::ffff:(?=\d)/i,"");
 if(!isIP(ip))return false;
 if(isIP(ip)===4&&ranges.check(ip,"ipv4"))return true;
 const hosts=["www.payfast.co.za","w1w.payfast.co.za","w2w.payfast.co.za"];
 const results=await Promise.allSettled(hosts.map(h=>resolve(h,{all:true})));
 return results.some(r=>r.status==="fulfilled"&&Array.isArray(r.value)&&r.value.some(a=>a.address===ip));
}
export async function verifyLiveServer(str,fetcher=fetch){
 try{const r=await fetcher(LIVE_HOST+"/eng/query/validate",{method:"POST",headers:{"content-type":"application/x-www-form-urlencoded"},body:str,redirect:"error",signal:AbortSignal.timeout(8000)});return r.ok&&(await r.text()).trim()==="VALID"}catch{return false}
}
function checkoutFields(c,o){
 const fields={merchant_id:c.merchantId,merchant_key:c.merchantKey,return_url:"https://www.cassidyprimeit.co.za/account.html?payment=returned",cancel_url:"https://www.cassidyprimeit.co.za/account.html?payment=cancelled",notify_url:"https://www.cassidyprimeit.co.za/api/payfast/itn",m_payment_id:o.id,amount:(o.amountCents/100).toFixed(2),item_name:o.kind==="service"?"Cassidy Prime IT service":"Cassidy Prime IT credits"};
 return {...fields,signature:signature(paramString(Object.entries(fields)),c.passphrase)};
}
function start(s,a,id,now){
 const o=s.orders[id],member=s.members[a?.member?.id],company=s.companies[a?.company?.id];
 if(!o||!member||member.revoked!==false||member.role!=="billing"||member.companyId!==company?.id||company.suspended||!(Date.parse(member.expires)>now.getTime())||o.companyId!==company.id||!["credits","service"].includes(o.kind)||o.currency!=="ZAR"||!Number.isSafeInteger(o.amountCents)||o.amountCents<(o.kind==="service"?500:5000)||o.amountCents>100000000||!["quoted","live_pending"].includes(o.state))return {ok:false};
 if(o.kind==="credits"&&(!Number.isSafeInteger(o.credits)||o.credits<1||o.credits>10000))return {ok:false};
 if(o.state==="quoted"){o.state="live_pending";o.liveStartedAt=now.toISOString()}
 return {ok:true,order:o};
}
function settle(s,n,now){
 const o=s.orders[n.id];
 if(!o||o.currency!=="ZAR"||o.amountCents!==n.amountCents||!["live_pending","live_paid"].includes(o.state))return {ok:false};
 if(o.state==="live_paid")return {ok:o.liveReference===n.reference,replay:true};
 if(Object.values(s.orders).some(x=>x.id!==o.id&&(x.liveReference===n.reference||x.reference===n.reference)))return {ok:false};
 // Payment evidence is retained even if the company became suspended.
 // Credits/fulfilment remain unavailable until explicit review.
 o.state="live_paid";o.liveReference=n.reference;o.livePaidAt=now.toISOString();o.method="payfast-live";o.reconciliationRequired=true;
 return {ok:true,replay:false};
}
// Fixed production registry, atomic conditional writes. Only invoked after release gate.
async function mutate(store,fn){
 for(let i=0;i<8;i++){
 const prev=await store.getWithMetadata("commercial/registry-v1",{type:"json",consistency:"strong"});
 if(!prev)return {ok:false};
 const s=structuredClone(prev.data),result=fn(s);if(!result.ok||result.replay)return result;
 const w=await store.set("commercial/registry-v1",JSON.stringify(s),{onlyIfMatch:prev.etag});
 if(w?.modified===true)return result;if(w?.modified!==false)throw Error("Atomic settlement unavailable");
 }throw Error("Payment registry busy");
}
export async function beginLockedLiveCheckout({req,env,open,account,id,merchant,now=new Date()}){
 if(!productionPaymentEnabled(req,env))return {ok:false};
 const {productionStore}=await import("./production-policy.mjs");
 if(!merchant||!/^\d{6,12}$/.test(merchant.merchantId)||!merchant.merchantKey||!merchant.passphrase)return {ok:false};
 const r=await mutate(productionStore(req,env,"ai",open),s=>start(s,account,id,now));
 return r.ok?{ok:true,action:LIVE_HOST+"/eng/process",fields:checkoutFields(merchant,r.order)}:r;
}
export async function completeLockedLivePayment({req,env,open,merchant,raw,now=new Date()}){
 if(!productionPaymentEnabled(req,env))return {ok:false};
 const {productionStore}=await import("./production-policy.mjs");
 const n=parseNotification(raw,merchant);
 if(!n||!await verifyLiveSource(req)||!await verifyLiveServer(n.str))return {ok:false};
 return mutate(productionStore(req,env,"ai",open),s=>inspectLiveNotification(raw,merchant,s.orders[n.id]).ok?settle(s,n,now):{ok:false});
}
// Local-only rehearsal: no caller-supplied store, no provider network, no real checkout URL.
export async function rehearseLivePayment({fixture,merchant,account,id,raw,sourceVerified=false,serverVerified=false,mode,now=new Date()}){
 if(fixture?.environment!=="synthetic"||!fixture.registry)return {ok:false};
 let state=structuredClone(fixture.registry),etag=0;
 const store={getWithMetadata:async()=>({data:structuredClone(state),etag:String(etag)}),set:async(_,v,o)=>{if(o.onlyIfMatch!==String(etag))return {modified:false};state=JSON.parse(v);etag++;return {modified:true}}};
 let r;
 if(mode==="checkout"){r=await mutate(store,s=>start(s,account,id,now));if(r.ok)r={ok:true,action:"https://synthetic.invalid/checkout",fields:checkoutFields(merchant,r.order)}}
 else if(mode==="notification"&&sourceVerified===true&&serverVerified===true){const n=parseNotification(raw,merchant);r=n?await mutate(store,s=>inspectLiveNotification(raw,merchant,s.orders[n.id]).ok?settle(s,n,now):{ok:false}):{ok:false}}
 else return {ok:false};
 return {...r,executionAuthorized:false,fixture:{environment:"synthetic",registry:state}};
}
