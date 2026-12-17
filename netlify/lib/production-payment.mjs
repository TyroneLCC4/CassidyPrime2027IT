import {productionIdentity} from "./production-policy.mjs";
import {parseNotification} from "./payfast.mjs";
const PAYMENTS_RELEASE_APPROVED=false;
export function productionPaymentEnabled(req,env){return PAYMENTS_RELEASE_APPROVED&&productionIdentity(req,env)&&env.CPIT_LIVE_PAYMENTS_ENABLED==="true"}
// No network or settlement occurs through this preflight.
export function inspectLiveNotification(raw,merchant,order){
 if(!merchant||!/^\d{6,12}$/.test(merchant.merchantId||"")||typeof merchant.passphrase!=="string"||!merchant.passphrase)return {ok:false};
 const n=parseNotification(raw,merchant);
 if(!n||!order||order.currency!=="ZAR"||order.id!==n.id||!Number.isSafeInteger(order.amountCents)||order.amountCents<1||order.amountCents!==n.amountCents||!["live_pending","live_paid"].includes(order.state)||order.state==="live_paid"&&order.liveReference!==n.reference)return {ok:false};
 return {ok:true,notice:n,executionAuthorized:false,required:["trusted-source","live-server-validation","atomic-settlement"]};
}
