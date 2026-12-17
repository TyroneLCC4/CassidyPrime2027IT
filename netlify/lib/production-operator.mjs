import {inspectProductionTrust} from "./production-trust.mjs";
import {verifyOperatorAuthorization} from "./operator-authorization.mjs";
// Read-only preflight. Trust manifest and site ID must come from independent custody.
export function preflightProductionOperator({payload,approvals,manifest,expectedSiteId}){
 try{
 const inspected=inspectProductionTrust(manifest,expectedSiteId);
 const trust=Object.fromEntries(manifest.approvers.map(a=>[a.id,a.publicKey]));
 if(payload?.siteId!==inspected.siteId||!verifyOperatorAuthorization(payload,approvals,trust))return {ok:false,error:"Operator authorization rejected.",executionAuthorized:false};
 return {ok:true,kind:payload.kind,siteId:inspected.siteId,origin:inspected.origin,approvers:inspected.approvers.filter(a=>approvals.some(b=>b.id===a.id)),executionAuthorized:false};
 }catch{return {ok:false,error:"Production trust validation rejected.",executionAuthorized:false};}
}
// Production operator entry point is deliberately locked in this release candidate.
// No environment flag or caller-supplied identity can unlock this function.
export async function executeProductionOperator(){
 return {ok:false,error:"Production operator execution is not authorized."};
}
