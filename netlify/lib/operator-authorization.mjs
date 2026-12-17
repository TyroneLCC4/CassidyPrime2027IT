import {createPublicKey,createHash,verify} from "node:crypto";
// Trust roots must be supplied independently of the signed request.
export function verifyOperatorAuthorization(payload,approvals,trust,now=Date.now()){
 if(!payload||!["initial-provision","final-admin-recovery"].includes(payload.kind)||typeof payload.siteId!=="string"||!payload.siteId||typeof payload.incident!=="string"||!payload.incident||typeof payload.nonce!=="string"||!/^[a-f0-9]{64}$/.test(payload.nonce)||!Number.isSafeInteger(payload.issuedAt)||!Number.isSafeInteger(payload.expiresAt)||payload.issuedAt>now||payload.expiresAt<=now||payload.expiresAt-payload.issuedAt>900000)return false;
 const common=["kind","siteId","incident","nonce","issuedAt","expiresAt"],specific=payload.kind==="initial-provision"?["name","email"]:["targetId","expectedVersion"];
 if(Object.keys(payload).some(k=>![...common,...specific].includes(k))||payload.siteId.length>128||payload.incident.length>500||!payload.incident.trim())return false;
 if(payload.kind==="initial-provision"&&(typeof payload.name!=="string"||!payload.name.trim()||payload.name.length>100||typeof payload.email!=="string"||payload.email.length>120||!/^\S+@\S+\.\S+$/.test(payload.email)))return false;
 if(payload.kind==="final-admin-recovery"&&(!/^[a-f0-9]{32}$/.test(payload.targetId||"")||!Number.isSafeInteger(payload.expectedVersion)||payload.expectedVersion<1))return false;
 if(!Array.isArray(approvals)||approvals.length!==2||!trust||typeof trust!=="object")return false;
 const bytes=Buffer.from(JSON.stringify(["cpit/operator-authorization/v1",payload.kind,payload.siteId,payload.incident,payload.targetId??null,payload.expectedVersion??null,payload.name??null,payload.email??null,payload.nonce,payload.issuedAt,payload.expiresAt]));
 const ids=new Set(),keys=new Set();
 try{for(const a of approvals){if(!a||Object.keys(a).some(k=>!["id","signature"].includes(k))||typeof a.id!=="string"||!a.id.trim()||a.id.length>128||!Object.hasOwn(trust,a.id)||ids.has(a.id)||a.id===payload.targetId||typeof a.signature!=="string"||!/^[A-Za-z0-9+/]{86}==$/.test(a.signature))return false;const key=createPublicKey(trust[a.id]);if(key.asymmetricKeyType!=="ed25519")return false;const fp=createHash("sha256").update(key.export({type:"spki",format:"der"})).digest("hex");if(keys.has(fp)||!verify(null,bytes,key,Buffer.from(a.signature,"base64")))return false;ids.add(a.id);keys.add(fp);}return true;}catch{return false;}
}
