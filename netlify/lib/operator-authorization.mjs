import {createPublicKey,createHash,verify} from "node:crypto";
// Trust roots must be supplied independently of the signed request.
export function verifyOperatorAuthorization(payload,approvals,trust,now=Date.now()){
 if(!payload||!["initial-provision","final-admin-recovery"].includes(payload.kind)||typeof payload.siteId!=="string"||!payload.siteId||typeof payload.incident!=="string"||!payload.incident||typeof payload.nonce!=="string"||!/^[a-f0-9]{64}$/.test(payload.nonce)||!Number.isSafeInteger(payload.issuedAt)||!Number.isSafeInteger(payload.expiresAt)||payload.issuedAt>now||payload.expiresAt<=now||payload.expiresAt-payload.issuedAt>900000)return false;
 if(!Array.isArray(approvals)||approvals.length!==2||!trust||typeof trust!=="object")return false;
 const bytes=Buffer.from(JSON.stringify(["cpit/operator-authorization/v1",payload.kind,payload.siteId,payload.incident,payload.targetId??null,payload.expectedVersion??null,payload.name??null,payload.email??null,payload.nonce,payload.issuedAt,payload.expiresAt]));
 const ids=new Set(),keys=new Set();
 try{for(const a of approvals){if(typeof a.id!=="string"||!Object.hasOwn(trust,a.id)||ids.has(a.id)||a.id===payload.targetId||typeof a.signature!=="string")return false;const key=createPublicKey(trust[a.id]);if(key.asymmetricKeyType!=="ed25519")return false;const fp=createHash("sha256").update(key.export({type:"spki",format:"der"})).digest("hex");if(keys.has(fp)||!verify(null,bytes,key,Buffer.from(a.signature,"base64")))return false;ids.add(a.id);keys.add(fp);}return true;}catch{return false;}
}
