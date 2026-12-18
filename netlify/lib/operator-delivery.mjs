import {createCipheriv,createDecipheriv,randomBytes} from "node:crypto";
function aad(siteId,nonce){
 if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(siteId)||!/^[a-f0-9]{64}$/.test(nonce))throw Error("Invalid receipt identity");
 return Buffer.from("cpit/production/operator-delivery/v1:"+siteId+":"+nonce);
}
function key(k){if(!Buffer.isBuffer(k)||k.length!==32)throw Error("Require independent 32-byte delivery key");return k}
export function sealOperatorDelivery(temporary,siteId,nonce,k){
 if(typeof temporary!=="string"||!/^[A-Za-z0-9_-]{32}$/.test(temporary))throw Error("Invalid temporary credential");
 const iv=randomBytes(12),c=createCipheriv("aes-256-gcm",key(k),iv);c.setAAD(aad(siteId,nonce));
 const ciphertext=Buffer.concat([c.update(temporary,"utf8"),c.final()]);
 return {version:1,siteId,nonce,iv:iv.toString("hex"),tag:c.getAuthTag().toString("hex"),ciphertext:ciphertext.toString("hex")};
}
export function openOperatorDelivery(e,siteId,nonce,k){
 if(!e||e.version!==1||e.siteId!==siteId||e.nonce!==nonce||!/^[a-f0-9]{24}$/.test(e.iv)||!/^[a-f0-9]{32}$/.test(e.tag)||!/^[a-f0-9]{64}$/.test(e.ciphertext))throw Error("Invalid delivery envelope");
 const d=createDecipheriv("aes-256-gcm",key(k),Buffer.from(e.iv,"hex"));d.setAAD(aad(siteId,nonce));d.setAuthTag(Buffer.from(e.tag,"hex"));
 return Buffer.concat([d.update(Buffer.from(e.ciphertext,"hex")),d.final()]).toString("utf8");
}
