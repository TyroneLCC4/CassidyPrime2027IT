import {randomBytes,createHash,scrypt as derive,timingSafeEqual} from "node:crypto";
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
const view=({id,name,email,role,active,mustChange})=>({id,name,email,role,active,mustChange});
async function password(p){const salt=randomBytes(16).toString("hex");return {salt,hash:(await scrypt(p,salt,64)).toString("hex")}}
export async function list(store){return Object.values((await read(store)).accounts).map(view)}
export async function create(store,b){
 const e=email(b.email),name=typeof b.name==="string"?b.name.trim().slice(0,100):"";
 if(!name||e.length>120||!/^\S+@\S+\.\S+$/.test(e)||!roles.includes(b.role))return fail("Invalid staff details.");
 const temporary=randomBytes(24).toString("base64url"),credentials=await password(temporary);
 return change(store,s=>{if(Object.values(s.accounts).some(a=>a.email===e)||Object.keys(s.accounts).length>=100)return fail("Duplicate email or staff limit reached.");
 const id=randomBytes(16).toString("hex"),a={id,name,email:e,role:b.role,active:true,mustChange:true,temporaryExpires:Date.now()+86400000,version:1,...credentials};s.accounts[id]=a;return {ok:true,account:view(a),temporary}});
}
export async function update(store,b){
 const temporary=b.action==="reset"?randomBytes(24).toString("base64url"):null,credentials=temporary?await password(temporary):null;
 return change(store,s=>{const a=Object.hasOwn(s.accounts,b.id)?s.accounts[b.id]:null;if(!a)return fail("Staff not found.");
 if(b.action==="reset"){Object.assign(a,credentials,{mustChange:true,temporaryExpires:Date.now()+86400000});}
 else if(b.action==="state"&&typeof b.active==="boolean")a.active=b.active;
 else if(b.action==="role"&&roles.includes(b.role))a.role=b.role;
 else if(b.action!=="revoke")return fail("Invalid action.");
 a.version++;return {ok:true,account:view(a),...(temporary?{temporary}:{})}});
}
export async function login(store,b){
 const e=email(b.email),a=Object.values((await read(store)).accounts).find(x=>x.email===e);
 if(typeof b.password!=="string"||b.password.length>128)return fail("Invalid credentials.");
 const candidate=await scrypt(b.password,a?.salt||"00000000000000000000000000000000",64);
 if(!a||!a.active||(a.mustChange&&(!Number.isFinite(a.temporaryExpires)||a.temporaryExpires<=Date.now()))||!(/^[a-f0-9]{128}$/.test(a.hash))||!timingSafeEqual(candidate,Buffer.from(a.hash,"hex")))return fail("Invalid credentials.");
 const token=randomBytes(32).toString("hex"),k=digest(token),now=Date.now();
 return change(store,s=>{const current=s.accounts[a.id];if(!current?.active||current.version!==a.version)return fail("Invalid credentials.");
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
