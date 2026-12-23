import {productionIdentity} from "./production-policy.mjs";
import {servicePaymentPermitted} from "./service-quote.mjs";
import {lookup} from "node:dns/promises";
import {isIP,BlockList} from "node:net";
import {parseNotification,paramString,signature} from "./payfast.mjs";
const PAYMENTS_RELEASE_APPROVED=false;
export function productionPaymentEnabled(req,env){return PAYMENTS_RELEASE_APPROVED&&productionIdentity(req,env)&&env.CPIT_LIVE_PAYMENTS_ENABLED==="true"}
// No network or settlement occurs through this preflight.
export function inspectLiveNotification(raw,merchant,order){
 if(!merchant||!/^\d{6,12}$/.test(merchant.merchantId||"")||typeof merchant.passphrase!=="string"||!merchant.passphrase)return {ok:false};
 const n=parseNotification(raw,merchant);
 if(!n||!order||order.currency!=="ZAR"||order.id!==n.id||!Number.isSafeInteger(order.amountCents)||order.amountCents<500||order.amountCents!==n.amountCents||!["live_pending","live_paid","confirmed"].includes(order.state)||order.state!=="live_pending"&&(order.liveReference!==n.reference||order.method!=="payfast-live"&&order.state==="confirmed"))return {ok:false};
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
 if(typeof id!=="string"||!/^[a-f0-9]{24}$/.test(id))return {ok:false};
 const o=s.orders[id],member=s.members[a?.member?.id],company=s.companies[a?.company?.id];
 if(!o||!member||member.revoked!==false||member.role!=="billing"||member.companyId!==company?.id||company.suspended||!(Date.parse(member.expires)>now.getTime())||o.companyId!==company.id||!["credits","service"].includes(o.kind)||o.currency!=="ZAR"||!Number.isSafeInteger(o.amountCents)||o.amountCents<(o.kind==="service"?500:5000)||o.amountCents>100000000||o.state!=="quoted")return {ok:false};
 if(!servicePaymentPermitted(o))return {ok:false};
 if(o.kind==="credits"&&(!Number.isSafeInteger(o.credits)||o.credits<1||o.credits>10000))return {ok:false};
 if(o.state==="quoted"){o.state="live_pending";o.liveStartedAt=now.toISOString()}
 return {ok:true,order:o};
}
function settle(s,n,now){
 const o=s.orders[n.id];
 if(!o||o.currency!=="ZAR"||o.amountCents!==n.amountCents||!["live_pending","live_paid","confirmed"].includes(o.state))return {ok:false};
 if(o.state!=="live_pending")return {ok:o.liveReference===n.reference&&o.method==="payfast-live",replay:true};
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
 if(!merchant||!/^\d{6,12}$/.test(merchant.merchantId||"")||!merchant.passphrase)return {ok:false};
 const n=parseNotification(raw,merchant);
 if(!n||!await verifyLiveSource(req)||!await verifyLiveServer(n.str))return {ok:false};
 return mutate(productionStore(req,env,"ai",open),s=>inspectLiveNotification(raw,merchant,s.orders[n.id]).ok?settle(s,n,now):{ok:false});
}

export function liveMerchantConfig(req,env){
 if(!productionPaymentEnabled(req,env))return null;
 const merchantId=env.CPIT_PAYFAST_MERCHANT_ID,merchantKey=env.CPIT_PAYFAST_MERCHANT_KEY,passphrase=env.CPIT_PAYFAST_PASSPHRASE;
 return /^\d{6,12}$/.test(merchantId||"")&&typeof merchantKey==="string"&&merchantKey.length>0&&typeof passphrase==="string"&&passphrase.length>0?{merchantId,merchantKey,passphrase}:null;
}
function review(s,actor,b,now){
 if(actor?.role!=="admin"||typeof actor.id!=="string"||!/^[a-f0-9]{32}$/.test(actor.id)||!b||typeof b.id!=="string"||!/^[a-f0-9]{24}$/.test(b.id)||b.verified!==true||typeof b.statementReference!=="string"||!/^[A-Za-z0-9._-]{3,80}$/.test(b.statementReference)||typeof b.reference!=="string"||!/^\d{1,30}$/.test(b.reference))return {ok:false};
 const o=s.orders[b.id],statement=b.statementReference.toUpperCase();
 if(!o||o.method!=="payfast-live"||o.liveReference!==b.reference||o.amountCents!==b.amountCents||o.currency!=="ZAR")return {ok:false};
 if(o.state==="confirmed")return {ok:o.reconciliation?.statementReference===statement,replay:true};
 if(o.state!=="live_paid"||o.reconciliationRequired!==true||!s.companies[o.companyId]||s.companies[o.companyId].suspended||!["credits","service"].includes(o.kind))return {ok:false};
 if(!servicePaymentPermitted(o))return {ok:false};
 if(Object.values(s.orders).some(x=>x.id!==o.id&&(x.reference===b.reference||x.liveReference===b.reference||x.reconciliation?.statementReference===statement)))return {ok:false};
 const period=now.toISOString().slice(0,7);
 // No silent expiry extension: cross-month credit payments need commercial review.
 if(o.kind==="credits"){
 if(o.livePaidAt?.slice(0,7)!==period||!Number.isSafeInteger(o.credits)||o.credits<1||o.credits>10000)return {ok:false};
 const total=Object.values(s.orders).filter(x=>x.companyId===o.companyId&&x.kind==="credits"&&x.state==="confirmed"&&x.period===period).reduce((n,x)=>n+x.credits,0);
 if(total+o.credits>100000)return {ok:false};
 }
 Object.assign(o,{state:"confirmed",reference:b.reference,period,confirmedAt:now.toISOString(),confirmedBy:actor.id,reconciliationRequired:false,reconciliation:{statementReference:statement,by:actor.id,at:now.toISOString()},...(o.kind==="service"?{fulfilment:"awaiting scheduling"}:{})});
 return {ok:true,replay:false};
}
export function paymentReviewQueue(registry,now=new Date()){
 return Object.values(registry?.orders||{}).filter(o=>["live_pending","live_paid"].includes(o.state)).map(o=>({id:o.id,companyId:o.companyId,state:o.state,kind:o.kind,amountCents:o.amountCents,liveReference:o.liveReference??null,ageHours:Math.max(0,Math.floor((now.getTime()-Date.parse(o.liveStartedAt||o.created))/3600000)),action:o.state==="live_pending"?"verify-with-provider-before-retry":"match-independent-statement"}));
}
export async function reconcileLockedLivePayment({req,env,open,actor,review:details,now=new Date()}){
 if(!productionPaymentEnabled(req,env))return {ok:false};
 const {productionStore}=await import("./production-policy.mjs");
 return mutate(productionStore(req,env,"ai",open),s=>review(s,actor,details,now));
}

// Local-only rehearsal: no caller-supplied store, no provider network, no real checkout URL.
export async function rehearseLivePayment({fixture,merchant,account,id,raw,sourceVerified=false,serverVerified=false,mode,actor,review:details,now=new Date()}){
 if(fixture?.environment!=="synthetic"||!fixture.registry)return {ok:false};
 let state=structuredClone(fixture.registry),etag=0;
 const store={getWithMetadata:async()=>({data:structuredClone(state),etag:String(etag)}),set:async(_,v,o)=>{if(o.onlyIfMatch!==String(etag))return {modified:false};state=JSON.parse(v);etag++;return {modified:true}}};
 let r;
 if(mode==="checkout"){r=await mutate(store,s=>start(s,account,id,now));if(r.ok)r={ok:true,action:"https://synthetic.invalid/checkout",fields:checkoutFields(merchant,r.order)}}
 else if(mode==="notification"&&sourceVerified===true&&serverVerified===true){const n=parseNotification(raw,merchant);r=n?await mutate(store,s=>inspectLiveNotification(raw,merchant,s.orders[n.id]).ok?settle(s,n,now):{ok:false}):{ok:false}}
 else if(mode==="reconcile")r=await mutate(store,s=>review(s,actor,details,now));
 else return {ok:false};
 return {...r,executionAuthorized:false,fixture:{environment:"synthetic",registry:state}};
}
