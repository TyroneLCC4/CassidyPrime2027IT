import {createPublicKey,createHash} from "node:crypto";
// Offline validation only. Never opens storage or authorizes execution.
export function inspectProductionTrust(manifest,expectedSiteId){
 if(typeof expectedSiteId!=="string"||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(expectedSiteId))throw Error("Invalid independently confirmed site ID");
 if(!manifest||Object.keys(manifest).sort().join(",")!=="approvers,origin,siteId,version"||manifest.version!==1||manifest.siteId!==expectedSiteId||manifest.origin!=="https://www.cassidyprimeit.co.za"||!Array.isArray(manifest.approvers)||manifest.approvers.length<2||manifest.approvers.length>10)throw Error("Invalid production trust manifest");
 const ids=new Set(),fingerprints=new Set(),approvers=[];
 for(const a of manifest.approvers){
 if(!a||Object.keys(a).sort().join(",")!=="id,publicKey"||typeof a.id!=="string"||!/^[A-Za-z0-9_-]{1,128}$/.test(a.id)||ids.has(a.id)||typeof a.publicKey!=="string"||a.publicKey.length>512||!/^-----BEGIN PUBLIC KEY-----\r?\n[\s\S]+\r?\n-----END PUBLIC KEY-----\s*$/.test(a.publicKey))throw Error("Invalid approver");
 const key=createPublicKey(a.publicKey);
 if(key.asymmetricKeyType!=="ed25519")throw Error("Require Ed25519 public key");
 const fingerprint=createHash("sha256").update(key.export({type:"spki",format:"der"})).digest("hex");
 if(fingerprints.has(fingerprint))throw Error("Duplicate approver key");
 ids.add(a.id);fingerprints.add(fingerprint);approvers.push({id:a.id,fingerprint});
 }
 return {version:1,siteId:expectedSiteId,origin:manifest.origin,approvers,executionAuthorized:false};
}
