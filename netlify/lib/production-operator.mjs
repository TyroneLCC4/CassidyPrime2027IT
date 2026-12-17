import {inspectProductionTrust} from "./production-trust.mjs";
import {productionIdentity,productionStore} from "./production-policy.mjs";
import {executeLockedProductionTransaction,retrieveLockedProductionReceipt,executeSignedOperatorRehearsal,retrieveSignedOperatorReceipt} from "./staff.mjs";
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
const PRODUCTION_OPERATOR_ENTRY_APPROVED=false;
export async function executeProductionOperator(args={}){
 if(!PRODUCTION_OPERATOR_ENTRY_APPROVED)return {ok:false,error:"Production operator execution is not authorized."};
 return runBoundProductionOperator(args);
}
async function runBoundProductionOperator({req,env,open,manifest,payload,approvals,receiptKey,mode="execute"}){
 if(!productionIdentity(req,env)||!["execute","retrieve"].includes(mode)||!Buffer.isBuffer(receiptKey)||receiptKey.length!==32)return {ok:false,error:"Production operator prerequisites rejected."};
 const siteId=env.CPIT_PRODUCTION_SITE_ID;
 const preflight=preflightProductionOperator({payload,approvals,manifest,expectedSiteId:siteId});
 if(!preflight.ok)return preflight;
 const trust=Object.fromEntries(manifest.approvers.map(a=>[a.id,a.publicKey]));
 const store=productionStore(req,env,"staff",open);
 const operation=mode==="retrieve"?retrieveLockedProductionReceipt:executeLockedProductionTransaction;
 return operation({store,payload,approvals,trust,siteId,receiptKey});
}

// Integrated offline rehearsal: production-shaped preflight is deliberately NOT
// translated into an executable authorization. A separately signed synthetic
// request is required, and the fixture store must be created locally.
export async function rehearseOperatorIntegration({production,synthetic,records,receiptKey,mode="execute"}){
 const preflight=preflightProductionOperator(production);
 if(!preflight.ok||!["execute","retrieve"].includes(mode)||!Buffer.isBuffer(receiptKey)||receiptKey.length!==32||!Array.isArray(records)||records.length>1||records.some(r=>r?.key!=="staff/registry-v1"))return {ok:false,error:"Rehearsal prerequisites rejected."};
 const p=synthetic?.payload;
 if(p?.siteId!=="synthetic-rehearsal"||p.kind!==production.payload.kind)return {ok:false,error:"Separate synthetic authorization required."};
 let record=records.length?{data:structuredClone(records[0].data),etag:"1"}:null,seq=1;
 const store={get:async()=>structuredClone(record?.data??null),getWithMetadata:async()=>structuredClone(record),set:async(_,v,o)=>{if(record?o.onlyIfMatch!==record.etag:!o.onlyIfNew)return {modified:false};record={data:JSON.parse(v),etag:String(++seq)};return {modified:true}}};
 const operation=mode==="retrieve"?retrieveSignedOperatorReceipt:executeSignedOperatorRehearsal;
 const result=await operation(store,p,synthetic.approvals,synthetic.trust,"synthetic-rehearsal",receiptKey);
 if(!result.ok)return result;
 return {ok:true,executionAuthorized:false,records:[{key:"staff/registry-v1",data:record.data},{key:"operator/temporary",data:{temporary:result.temporary}}]};
}
