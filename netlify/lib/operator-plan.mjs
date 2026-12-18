import {createCipheriv,createDecipheriv,randomBytes,createHash} from "node:crypto";
const aad=Buffer.from("cpit/production/operator-plan/v1");
export function sealOperatorPlan(plan,key){
 if(!Buffer.isBuffer(key)||key.length!==32)throw Error("Require 32-byte operator key");
 if(!["initial-provision","final-admin-recovery"].includes(plan.kind)||!plan.siteId||!plan.incident||!Array.isArray(plan.approvers)||new Set(plan.approvers).size<2)throw Error("Independent authorization and site identity required");
 const iv=randomBytes(12),c=createCipheriv("aes-256-gcm",key,iv);c.setAAD(aad);
 const data=Buffer.concat([c.update(JSON.stringify({...plan,created:new Date().toISOString(),executionAuthorized:false})),c.final()]);
 return {version:1,iv:iv.toString("hex"),tag:c.getAuthTag().toString("hex"),data:data.toString("base64")};
}
export function openOperatorPlan(envelope,key){
 if(envelope.version!==1||!Buffer.isBuffer(key)||key.length!==32)throw Error("Invalid envelope");
 const d=createDecipheriv("aes-256-gcm",key,Buffer.from(envelope.iv,"hex"));d.setAAD(aad);d.setAuthTag(Buffer.from(envelope.tag,"hex"));return JSON.parse(Buffer.concat([d.update(Buffer.from(envelope.data,"base64")),d.final()]));
}
