import {verifyOperatorAuthorization} from "./operator-authorization.mjs";
import {randomBytes,createHash,createHmac,createCipheriv,createDecipheriv,scrypt as derive,timingSafeEqual} from "node:crypto";
import {promisify} from "node:util";
const scrypt=promisify(derive), key="staff/registry-v1", roles=["admin","manager","engineer","commercial"];
const digest=x=>createHash("sha256").update(x).digest("hex");
const email=x=>typeof x==="string"?x.trim().toLowerCase():"";
const validPassword=x=>typeof x==="string"&&x.length>=14&&x.length<=128;
const read=async store=>await store.get(key,{type:"json",consistency:"strong"})||{accounts:{},sessions:{}};
async function change(store,fn){
 for(let i=0;i<8;i++){
 const old=await store.getWithMetadata(key,{type:"json",consistency:"strong"}),s=old?.data||{accounts:{},sessions:{}};
 const result=fn(s);if(!result.ok)return result;
 const w=await store.set(key,JSON.stringify(s),old?{onlyIfMatch:old.etag}:{onlyIfNew:true});
 if(w?.modified===true)return result;if(w?.modified!==false)throw Error("Atomic staff storage unavailable");
 }throw Error("Staff storage busy");
}
const fail=error=>({ok:false,error});
const view=({id,name,email,role,active,mustChange,mfa})=>({id,name,email,role,active,mustChange,mfaEnabled:!!mfa});
async function password(p){const salt=randomBytes(16).toString("hex");return {salt,hash:(await scrypt(p,salt,64)).toString("hex")}}
export async function list(store){return Object.values((await read(store)).accounts).map(view)}
export async function create(store,b,actor){
 const e=email(b.email),name=typeof b.name==="string"?b.name.trim().slice(0,100):"";
 if(!name||e.length>120||!/^\S+@\S+\.\S+$/.test(e)||!roles.includes(b.role))return fail("Invalid staff details.");
 const temporary=randomBytes(24).toString("base64url"),credentials=await password(temporary);
 return change(store,s=>{const caller=actor&&s.accounts[actor.id];if(!caller?.active||caller.role!=="admin"||caller.mustChange||!caller.mfa||caller.version!==actor.version)return fail("Administrator session changed.");if(Object.values(s.accounts).some(a=>a.email===e)||Object.keys(s.accounts).length>=100)return fail("Duplicate email or staff limit reached.");
 const id=randomBytes(16).toString("hex"),a={id,name,email:e,role:b.role,active:true,mustChange:true,temporaryExpires:Date.now()+86400000,version:1,...credentials};s.accounts[id]=a;return {ok:true,account:view(a),temporary}});
}
export async function update(store,b,actor){
 const temporary=b.action==="reset"?randomBytes(24).toString("base64url"):null,credentials=temporary?await password(temporary):null;
 return change(store,s=>{const caller=actor&&s.accounts[actor.id];if(!caller?.active||caller.role!=="admin"||caller.mustChange||!caller.mfa||caller.version!==actor.version)return fail("Administrator session changed.");const a=Object.hasOwn(s.accounts,b.id)?s.accounts[b.id]:null;if(!a)return fail("Staff not found.");
 const ready=x=>x.active&&x.role==="admin"&&!x.mustChange&&!!x.mfa;
 if(ready(a)&&!Object.values(s.accounts).some(x=>x.id!==a.id&&ready(x))&&(b.action==="reset"||b.action==="state"&&b.active===false||b.action==="role"&&b.role!=="admin"))return fail("Cannot disable the last MFA administrator.");
 if(b.action==="reset"){Object.assign(a,credentials,{mustChange:true,temporaryExpires:Date.now()+86400000});}
 else if(b.action==="state"&&typeof b.active==="boolean")a.active=b.active;
 else if(b.action==="role"&&roles.includes(b.role))a.role=b.role;
 else if(b.action!=="revoke")return fail("Invalid action.");
 a.version++;delete a.pendingMfa;delete a.pendingReplacement;return {ok:true,account:view(a),...(temporary?{temporary}:{})}});
}
export async function login(store,b,encryptionKey){
 const e=email(b.email),a=Object.values((await read(store)).accounts).find(x=>x.email===e);
 if(typeof b.password!=="string"||b.password.length>128)return fail("Invalid credentials.");
 const candidate=await scrypt(b.password,a?.salt||"00000000000000000000000000000000",64);
 if(!a||!a.active||(a.mustChange&&(!Number.isFinite(a.temporaryExpires)||a.temporaryExpires<=Date.now()))||!(/^[a-f0-9]{128}$/.test(a.hash))||!timingSafeEqual(candidate,Buffer.from(a.hash,"hex")))return fail("Invalid credentials.");
 const token=randomBytes(32).toString("hex"),k=digest(token),now=Date.now();
 return change(store,s=>{const current=s.accounts[a.id];if(!current?.active||current.version!==a.version)return fail("Invalid credentials.");
 if(current.mfa){const step=verifyCode(unseal(current.mfa.secret,encryptionKey),b.code,current.mfa.last,now);if(step===null){const code=typeof b.code==="string"?b.code.trim().toLowerCase():"";const hash=/^[a-f0-9]{32}$/.test(code)?digest(code):null;const index=hash?(current.mfa.recovery||[]).indexOf(hash):-1;if(index<0)return fail("Invalid credentials or authenticator code.");current.mfa.recovery.splice(index,1);delete current.pendingMfa;}else current.mfa.last=step;}
 for(const [id,v] of Object.entries(s.sessions))if(v.exp<=now||s.accounts[v.id]?.version!==v.version)delete s.sessions[id];
 if(Object.keys(s.sessions).length>=1000)return fail("Session capacity reached.");
 s.sessions[k]={id:a.id,version:a.version,exp:now+28800000};return {ok:true,token,account:view(current)}});
}
export function token(req){return (req.headers.get("cookie")||"").match(/(?:^|;\s*)cpt_staff=([a-f0-9]{64})(?:;|$)/)?.[1]}
export const cookie=(t="")=>"cpt_staff="+t+"; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age="+(t?28800:0);
export async function session(store,req){const t=token(req);if(!t)return null;const s=await read(store),v=s.sessions[digest(t)],a=v&&s.accounts[v.id];return a?.active&&v.exp>Date.now()&&v.version===a.version?{...view(a),version:a.version}:null}
export async function logout(store,req){const t=token(req);if(!t)return {ok:true};return change(store,s=>{delete s.sessions[digest(t)];return {ok:true}})}
export async function replacePassword(store,me,p){if(!validPassword(p))return fail("Use 14–128 characters.");const credentials=await password(p);return change(store,s=>{const a=s.accounts[me.id];if(!a?.active||a.version!==me.version)return fail("Session changed.");Object.assign(a,credentials,{mustChange:false,temporaryExpires:null,version:a.version+1});return {ok:true}})}

export async function throttle(store,key,limit,now=Date.now()){
 const path="throttle/"+key;
 for(let i=0;i<8;i++){
 const prev=await store.getWithMetadata(path,{type:"json",consistency:"strong"});
 const old=prev?.data, state=old&&now-old.start<900000?old:{start:now,n:0};
 if(state.n>=limit)return false;
 state.n++;
 const w=await store.set(path,JSON.stringify(state),prev?{onlyIfMatch:prev.etag}:{onlyIfNew:true});
 if(w?.modified===true)return true;
 if(w?.modified!==false)throw Error("Atomic throttle unavailable");
 }return false;
}

const alphabet="ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
function base32(buf){let bits=0,v=0,out="";for(const b of buf){v=(v<<8)|b;bits+=8;while(bits>=5){out+=alphabet[(v>>>(bits-=5))&31]}}if(bits)out+=alphabet[(v<<(5-bits))&31];return out}
const keyFor=k=>createHash("sha256").update("staff-mfa-v1:"+k).digest();
function seal(raw,k){const iv=randomBytes(12),c=createCipheriv("aes-256-gcm",keyFor(k),iv);return Buffer.concat([iv,c.update(raw),c.final(),c.getAuthTag()]).toString("base64")}
function unseal(v,k){const b=Buffer.from(v,"base64"),d=createDecipheriv("aes-256-gcm",keyFor(k),b.subarray(0,12));d.setAuthTag(b.subarray(-16));return Buffer.concat([d.update(b.subarray(12,-16)),d.final()])}
export function totp(raw,step){const b=Buffer.alloc(8);b.writeBigUInt64BE(BigInt(step));const h=createHmac("sha1",raw).update(b).digest(),i=h[19]&15;return String((h.readUInt32BE(i)&0x7fffffff)%1000000).padStart(6,"0")}
function verifyCode(raw,code,last,now=Date.now()){if(typeof code!=="string"||!/^\d{6}$/.test(code))return null;const step=Math.floor(now/30000);for(const n of [step,step-1,step+1])if(n>(last??-1)&&timingSafeEqual(Buffer.from(totp(raw,n)),Buffer.from(code)))return n;return null}
export async function beginMfa(store,me,k){const raw=randomBytes(20);return change(store,s=>{const a=s.accounts[me.id];if(!a?.active||a.version!==me.version||a.mustChange||a.mfa)return fail("MFA enrollment unavailable.");a.pendingMfa={secret:seal(raw,k),expires:Date.now()+600000};return {ok:true,secret:base32(raw)}})}
export async function confirmMfa(store,me,code,k){return change(store,s=>{const a=s.accounts[me.id];if(!a?.active||a.version!==me.version||a.mustChange||a.mfa||!a.pendingMfa||a.pendingMfa.expires<=Date.now())return fail("Start enrollment again.");const step=verifyCode(unseal(a.pendingMfa.secret,k),code,null);if(step===null)return fail("Invalid authenticator code.");a.mfa={secret:a.pendingMfa.secret,last:step};delete a.pendingMfa;a.version++;return {ok:true}})}

export async function recoveryCodes(store,me,b,k){
 const a=(await read(store)).accounts[me.id];
 if(!a?.active||!a.mfa||a.mustChange||a.version!==me.version||typeof b.password!=="string"||b.password.length>128)return fail("Authentication required.");
 const candidate=await scrypt(b.password,a.salt,64);
 if(!timingSafeEqual(candidate,Buffer.from(a.hash,"hex")))return fail("Invalid credentials.");
 const codes=Array.from({length:8},()=>randomBytes(16).toString("hex"));
 return change(store,s=>{const current=s.accounts[me.id];if(!current?.active||current.version!==me.version||!current.mfa)return fail("Session changed.");const step=verifyCode(unseal(current.mfa.secret,k),b.code,current.mfa.last);if(step===null)return fail("Use a fresh authenticator code.");current.mfa.last=step;current.mfa.recovery=codes.map(digest);return {ok:true,codes}});
}
export async function hasMfaAdmin(store){return Object.values((await read(store)).accounts).some(a=>a.active&&a.role==="admin"&&!a.mustChange&&a.mfa)}

 // Operator-only primitive; no HTTP bootstrap route.
export async function provisionInitialAdmin(store,b){
 const e=email(b.email),name=typeof b.name==="string"?b.name.trim().slice(0,100):"";
 if(!name||e.length>120||!/^\S+@\S+\.\S+$/.test(e))return fail("Invalid administrator details.");
 const temporary=randomBytes(24).toString("base64url"),credentials=await password(temporary);
 return change(store,s=>{if(Object.keys(s.accounts).length||Object.keys(s.sessions).length||s.bootstrapUsed)return fail("Initial provisioning unavailable.");
 const id=randomBytes(16).toString("hex"),a={id,name,email:e,role:"admin",active:true,mustChange:true,temporaryExpires:Date.now()+86400000,version:1,...credentials};
 s.accounts[id]=a;s.bootstrapUsed=true;return {ok:true,account:view(a),temporary}});
}
export async function beginReplacement(store,me,b,k){
 const a=(await read(store)).accounts[me?.id];
 if(!a?.active||!a.mfa||a.mustChange||a.version!==me.version||!validPassword(b.password)||!/^[a-f0-9]{128}$/.test(a.hash))return fail("Authentication required.");
 if(!timingSafeEqual(await scrypt(b.password,a.salt,64),Buffer.from(a.hash,"hex")))return fail("Invalid credentials.");
 const raw=randomBytes(20);
 return change(store,s=>{const x=s.accounts[me.id];if(!x?.active||x.version!==me.version||!x.mfa||x.mustChange)return fail("Session changed.");
 const step=verifyCode(unseal(x.mfa.secret,k),b.code,x.mfa.last);
 if(step===null){const code=typeof b.code==="string"?b.code.trim().toLowerCase():"",index=/^[a-f0-9]{32}$/.test(code)?(x.mfa.recovery||[]).indexOf(digest(code)):-1;if(index<0)return fail("Fresh authenticator or unused recovery code required.");x.mfa.recovery.splice(index,1);}else x.mfa.last=step;x.pendingReplacement={secret:seal(raw,k),expires:Date.now()+600000};return {ok:true,secret:base32(raw)}});
}
export async function confirmReplacement(store,me,code,k){
 return change(store,s=>{const a=s.accounts[me?.id];if(!a?.active||a.version!==me.version||a.mustChange||!a.mfa||!a.pendingReplacement||a.pendingReplacement.expires<=Date.now())return fail("Start replacement again.");
 const step=verifyCode(unseal(a.pendingReplacement.secret,k),code,null);if(step===null)return fail("Invalid new authenticator code.");
 a.mfa={secret:a.pendingReplacement.secret,last:step};delete a.pendingReplacement;delete a.pendingMfa;a.version++;return {ok:true}});
}

 // Two independent administrators, neither the target; fresh TOTP at each approval.
export async function approveRecovery(store,me,b,k){
 const a=(await read(store)).accounts[me?.id];
 if(!a?.active||a.role!=="admin"||a.mustChange||!a.mfa||a.version!==me.version||!validPassword(b.password)||!/^[a-f0-9]{128}$/.test(a.hash))return fail("Administrator authentication required.");
 if(!timingSafeEqual(await scrypt(b.password,a.salt,64),Buffer.from(a.hash,"hex")))return fail("Invalid credentials.");
 const temporary=randomBytes(24).toString("base64url"),credentials=await password(temporary),now=Date.now();
 return change(store,s=>{
 const ready=x=>x?.active&&x.role==="admin"&&!x.mustChange&&!!x.mfa;
 const caller=s.accounts[me.id],target=Object.hasOwn(s.accounts,b.id)?s.accounts[b.id]:null;
 if(!ready(caller)||caller.version!==me.version||!target?.active||!target.mfa||target.id===caller.id)return fail("Recovery not permitted.");
 const step=verifyCode(unseal(caller.mfa.secret,k),b.code,caller.mfa.last,now);if(step===null)return fail("Fresh authenticator required.");
 const pending=target.recoveryApproval;
 if(!pending||pending.expires<=now||pending.targetVersion!==target.version){
 const reason=typeof b.reason==="string"?b.reason.trim().slice(0,500):"";
 if(!reason)return fail("Verified identity and recovery reason required.");
 caller.mfa.last=step;target.recoveryApproval={by:caller.id,version:caller.version,targetVersion:target.version,expires:now+900000,reason};
 return {ok:true,pending:true};
 }
 const first=s.accounts[pending.by];if(!ready(first)||first.version!==pending.version||first.id===caller.id||first.id===target.id)return fail("Independent second administrator required.");
 caller.mfa.last=step;Object.assign(target,credentials,{mustChange:true,temporaryExpires:now+900000,version:target.version+1});
 delete target.mfa;delete target.pendingMfa;delete target.pendingReplacement;delete target.recoveryApproval;
 target.lastRecovery={at:new Date(now).toISOString(),approvers:[first.id,caller.id],reason:pending.reason};
 return {ok:true,pending:false,account:view(target),temporary};
 });
}

 // Offline incident rehearsal primitive. Never exposed through HTTP.
export async function rehearseFinalAdminRecovery(store,b){
 if(b?.environment!=="synthetic-rehearsal"||typeof b.incident!=="string"||!b.incident.trim()||!Array.isArray(b.approvers)||new Set(b.approvers).size!==2)return fail("Restricted rehearsal authorization required.");
 const temporary=randomBytes(24).toString("base64url"),credentials=await password(temporary);
 return change(store,s=>{const ready=Object.values(s.accounts).filter(a=>a.active&&a.role==="admin"&&!a.mustChange&&a.mfa);
 if(ready.length!==1||ready[0].id!==b.id||ready[0].version!==b.expectedVersion)return fail("Final administrator state changed.");
 const a=ready[0];Object.assign(a,credentials,{mustChange:true,temporaryExpires:Date.now()+900000,version:a.version+1});delete a.mfa;delete a.pendingMfa;delete a.pendingReplacement;delete a.recoveryApproval;
 s.sessions={};a.lastRecovery={at:new Date().toISOString(),incident:b.incident,approvers:b.approvers,mode:"offline-rehearsal"};return {ok:true,account:view(a),temporary};});
}

 // Candidate-only signed transaction; production execution remains unconditionally locked.
export async function executeSignedOperatorRehearsal(store,p,approvals,trust,siteId,receiptKey){
 if(siteId!=="synthetic-rehearsal")return fail("Operator authorization rejected.");
 return signedOperatorTransaction(store,p,approvals,trust,siteId,receiptKey);
}
// Candidate production transaction adapter. The compile-time lock is intentional;
// no environment setting or supplied callback can enable it.
const PRODUCTION_OPERATOR_RELEASE_APPROVED=false;
export async function executeLockedProductionTransaction({store,payload,approvals,trust,siteId,receiptKey}={}){
 if(!PRODUCTION_OPERATOR_RELEASE_APPROVED)return fail("Production operator execution is not authorized.");
 if(siteId==="synthetic-rehearsal"||!Buffer.isBuffer(receiptKey)||receiptKey.length!==32)return fail("Production transaction prerequisites rejected.");
 return signedOperatorTransaction(store,payload,approvals,trust,siteId,receiptKey);
}
// Private transaction core.
async function signedOperatorTransaction(store,p,approvals,trust,siteId,receiptKey){
 if(p?.siteId!==siteId||!verifyOperatorAuthorization(p,approvals,trust))return fail("Operator authorization rejected.");
 if(receiptKey!==undefined&&(!Buffer.isBuffer(receiptKey)||receiptKey.length!==32))return fail("Invalid rehearsal receipt key.");
 const e=email(p.email),name=typeof p.name==="string"?p.name.trim().slice(0,100):"";
 if(p.kind==="initial-provision"&&(!name||e.length>120||!/^\S+@\S+\.\S+$/.test(e)))return fail("Invalid administrator details.");
 const temporary=randomBytes(24).toString("base64url"),credentials=await password(temporary);
 return change(store,s=>{
 if(!verifyOperatorAuthorization(p,approvals,trust))return fail("Authorization expired.");
 s.operatorNonces??={};if(Object.hasOwn(s.operatorNonces,p.nonce))return fail("Authorization already consumed.");
 let a;
 if(p.kind==="initial-provision"){
 if(Object.keys(s.accounts).length||Object.keys(s.sessions).length||s.bootstrapUsed)return fail("Initial provisioning unavailable.");
 const id=randomBytes(16).toString("hex");a={id,name,email:e,role:"admin",active:true,mustChange:true,temporaryExpires:Date.now()+900000,version:1,...credentials};s.accounts[id]=a;s.bootstrapUsed=true;
 }else{
 const ready=Object.values(s.accounts).filter(x=>x.active&&x.role==="admin"&&!x.mustChange&&x.mfa);
 if(ready.length!==1||ready[0].id!==p.targetId||ready[0].version!==p.expectedVersion)return fail("Final administrator state changed.");
 a=ready[0];Object.assign(a,credentials,{mustChange:true,temporaryExpires:Date.now()+900000,version:a.version+1});delete a.mfa;delete a.pendingMfa;delete a.pendingReplacement;delete a.recoveryApproval;s.sessions={};
 }
 s.operatorNonces[p.nonce]={kind:p.kind,incident:p.incident,at:new Date().toISOString(),approvers:approvals.map(x=>x.id),target:a.id};if(receiptKey){
 const iv=randomBytes(12),cipher=createCipheriv("aes-256-gcm",receiptKey,iv);
 cipher.setAAD(Buffer.from((siteId==="synthetic-rehearsal"?"cpit/synthetic/operator-receipt/v1:":"cpit/production/operator-receipt/v1:"+siteId+":")+p.nonce));
 const ciphertext=Buffer.concat([cipher.update(temporary,"utf8"),cipher.final()]);
 s.operatorNonces[p.nonce].accountVersion=a.version;
 s.operatorNonces[p.nonce].authorizationDigest=digest(JSON.stringify([p.kind,p.siteId,p.incident,p.targetId??null,p.expectedVersion??null,p.name??null,p.email??null,p.nonce,p.issuedAt,p.expiresAt]));
 s.operatorNonces[p.nonce].receipt={iv:iv.toString("hex"),tag:cipher.getAuthTag().toString("hex"),ciphertext:ciphertext.toString("hex")};
 }
 return {ok:true,account:view(a),temporary};
 });
}

 // Read-only synthetic receipt retrieval; never exposed through HTTP.
export async function retrieveSignedOperatorReceipt(store,p,approvals,trust,siteId,receiptKey){
 if(siteId!=="synthetic-rehearsal")return fail("Receipt authorization rejected.");
 return signedOperatorReceipt(store,p,approvals,trust,siteId,receiptKey);
}
export async function retrieveLockedProductionReceipt({store,payload,approvals,trust,siteId,receiptKey}={}){
 if(!PRODUCTION_OPERATOR_RELEASE_APPROVED)return fail("Production operator execution is not authorized.");
 if(siteId==="synthetic-rehearsal")return fail("Production receipt prerequisites rejected.");
 return signedOperatorReceipt(store,payload,approvals,trust,siteId,receiptKey);
}
async function signedOperatorReceipt(store,p,approvals,trust,siteId,receiptKey){
 if(p?.siteId!==siteId||!verifyOperatorAuthorization(p,approvals,trust)||!Buffer.isBuffer(receiptKey)||receiptKey.length!==32)return fail("Receipt authorization rejected.");
 const state=await read(store),entry=state.operatorNonces?.[p.nonce],a=state.accounts[entry?.target];
 if(!entry?.receipt||entry.kind!==p.kind||entry.incident!==p.incident||!a?.active||!a.mustChange||a.temporaryExpires<=Date.now()||a.version!==entry.accountVersion||entry.authorizationDigest!==digest(JSON.stringify([p.kind,p.siteId,p.incident,p.targetId??null,p.expectedVersion??null,p.name??null,p.email??null,p.nonce,p.issuedAt,p.expiresAt])))return fail("Receipt unavailable.");
 try{
 const d=createDecipheriv("aes-256-gcm",receiptKey,Buffer.from(entry.receipt.iv,"hex"));
 d.setAAD(Buffer.from((siteId==="synthetic-rehearsal"?"cpit/synthetic/operator-receipt/v1:":"cpit/production/operator-receipt/v1:"+siteId+":")+p.nonce));d.setAuthTag(Buffer.from(entry.receipt.tag,"hex"));
 const temporary=Buffer.concat([d.update(Buffer.from(entry.receipt.ciphertext,"hex")),d.final()]).toString();
 return {ok:true,account:view(a),temporary};
 }catch{return fail("Receipt unavailable.");}
}
