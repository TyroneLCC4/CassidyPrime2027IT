import test from "node:test";
import assert from "node:assert/strict";
import * as commercial from "../netlify/lib/ai-commercial.mjs";
import * as staff from "../netlify/lib/staff.mjs";
import {estimateSupport} from "../netlify/lib/pricing.mjs";
class Store {
 constructor(data){this.data=new Map(data?[["commercial/registry-v1",{data,etag:"1"}]]:[]);this.seq=1}
 async get(k){return structuredClone(this.data.get(k)?.data??null)}
 async getWithMetadata(k){return structuredClone(this.data.get(k)??null)}
 async set(k,v,opt){const old=this.data.get(k);if(opt.onlyIfNew&&old||opt.onlyIfMatch&&old?.etag!==opt.onlyIfMatch)return {modified:false};this.data.set(k,{data:JSON.parse(v),etag:String(++this.seq)});return {modified:true}}
}
const cid="a".repeat(24),oid="b".repeat(24),other="c".repeat(24);
const fixture=()=>new Store({companies:{[cid]:{id:cid,name:"Test"},[other]:{id:other,name:"Other"}},members:{},costs:{},orders:{[oid]:{id:oid,kind:"service",companyId:cid,state:"sandbox_paid",amountCents:85000,sandboxReference:"secret",requestedBy:"internal",varianceReason:"internal",job:{staffId:"engineer",state:"completed",entries:[{minutes:30,note:"private"}]}}}});
test("customer projection excludes internal fields and other company orders",async()=>{const st=fixture();const d=await commercial.clientView(st,{company:{id:cid},member:{role:"billing"}});assert.equal(d.orders.length,1);assert.equal(d.orders[0].sandboxReference,undefined);assert.equal(d.orders[0].requestedBy,undefined);assert.equal(d.orders[0].varianceReason,undefined);assert.equal(d.orders[0].job.entries,undefined);assert.equal((await commercial.clientView(st,{company:{id:other},member:{role:"billing"}})).orders.length,0)});
test("report ownership and duplicate prevention",async()=>{const st=fixture(),b={id:oid,step:"report",summary:"Test",outcome:"resolved"};assert.equal((await commercial.staffJobAction(st,{id:"other",role:"engineer"},b)).ok,false);assert.equal((await commercial.staffJobAction(st,{id:"engineer",role:"commercial"},b)).ok,false);assert.equal((await commercial.staffJobAction(st,{id:"engineer",role:"engineer"},b)).ok,true);assert.equal((await commercial.staffJobAction(st,{id:"engineer",role:"engineer"},b)).ok,false)});
test("sandbox payment replay is idempotent; wrong amount rejected",async()=>{const st=fixture();assert.equal((await commercial.completeSandbox(st,{id:oid,amountCents:85000,reference:"secret"})).ok,true);assert.equal((await commercial.completeSandbox(st,{id:oid,amountCents:84999,reference:"secret"})).ok,false);assert.equal((await commercial.completeSandbox(st,{id:oid,amountCents:85000,reference:"different"})).ok,false)});
test("cost permission and duplicate labour",async()=>{const st=fixture(),b={id:oid,kind:"labour",amountCents:25000,note:"Test",reference:"TEST-1"};assert.equal((await commercial.recordSandboxCost(st,{role:"engineer"},b)).ok,false);const r=await commercial.recordSandboxCost(st,{role:"commercial",id:"finance"},b);assert.equal(r.entry.amountCents,12500);assert.equal((await commercial.recordSandboxCost(st,{role:"commercial"}, {...b,reference:"TEST-2"})).ok,false)});
test("pricing minimums and increments",()=>{assert.equal(estimateSupport("remote",15).amountCents,32500);assert.equal(estimateSupport("onsite",60).amountCents,85000);assert.equal(estimateSupport("remote",45).amountCents,48750)});
test("atomic throttle under concurrent requests",async()=>{const st=new Store();const r=await Promise.all(Array.from({length:8},()=>staff.throttle(st,"test",5,1000)));assert.equal(r.filter(Boolean).length,5)});
test("temporary password replacement revokes session",async()=>{const st=new Store(),r=await staff.provisionInitialAdmin(st,{name:"Test",email:"test@example.invalid"});assert.equal(r.ok,true);const l=await staff.login(st,{email:"test@example.invalid",password:r.temporary});assert.equal(l.ok,true);const req=new Request("https://example.invalid",{headers:{cookie:"cpt_staff="+l.token}});const me=await staff.session(st,req);assert.equal(me.mustChange,true);assert.equal((await staff.replacePassword(st,me,"synthetic-password-123")).ok,true);assert.equal(await staff.session(st,req),null)});

test("TOTP RFC test vector truncated to six digits",()=>{assert.equal(staff.totp(Buffer.from("12345678901234567890"),1),"287082")});

test("recovery codes require password and fresh TOTP and are single use",async()=>{
 const st=new Store(),key="synthetic-encryption-key",p="synthetic-password-123",r=await staff.provisionInitialAdmin(st,{name:"Recovery",email:"recovery@example.invalid"});
 const req=l=>new Request("https://example.invalid",{headers:{cookie:"cpt_staff="+l.token}});
 let l=await staff.login(st,{email:"recovery@example.invalid",password:r.temporary},key);
 await staff.replacePassword(st,await staff.session(st,req(l)),p);
 l=await staff.login(st,{email:"recovery@example.invalid",password:p},key);
 const me=await staff.session(st,req(l)),en=await staff.beginMfa(st,me,key);
 const alphabet="ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";let bits=0,v=0,bytes=[];for(const c of en.secret){v=(v<<5)|alphabet.indexOf(c);bits+=5;if(bits>=8)bytes.push((v>>>(bits-=8))&255)}
 const raw=Buffer.from(bytes),step=Math.floor(Date.now()/30000);
 assert.equal((await staff.confirmMfa(st,me,staff.totp(raw,step-1),key)).ok,true);
 assert.equal(await staff.hasMfaAdmin(st),true);
 l=await staff.login(st,{email:"recovery@example.invalid",password:p,code:staff.totp(raw,step)},key);assert.equal(l.ok,true);
 const m=await staff.session(st,req(l)),code=staff.totp(raw,step+1);
 assert.equal((await staff.recoveryCodes(st,m,{password:"wrong",code},key)).ok,false);
 const result=await staff.recoveryCodes(st,m,{password:p,code},key);assert.equal(result.ok,true);assert.equal(result.codes.length,8);
 const stored=await st.get("staff/registry-v1");assert.equal(JSON.stringify(stored).includes(result.codes[0]),false);
 const b={email:"recovery@example.invalid",password:p,code:result.codes[0]};
 const attempts=await Promise.all([staff.login(st,b,key),staff.login(st,b,key)]);assert.equal(attempts.filter(x=>x.ok).length,1);
});

test("encrypted synthetic backup restores to empty rehearsal store and rejects tampering",async()=>{
 const {encryptSnapshot,decryptSnapshot,restoreRehearsal}=await import("../netlify/lib/backup-rehearsal.mjs");
 const key=Buffer.alloc(32,7),records=[{key:"commercial/registry-v1",data:{orders:{test:{state:"sandbox_paid"}}}},{key:"staff/registry-v1",data:{accounts:{},sessions:{}}}];
 const snapshot=encryptSnapshot(records,key);assert.equal(JSON.stringify(snapshot).includes("sandbox_paid"),false);
 assert.deepEqual(decryptSnapshot(snapshot,key),records);
 assert.throws(()=>decryptSnapshot(snapshot,Buffer.alloc(32,8)));
 assert.throws(()=>decryptSnapshot({...snapshot,tag:Buffer.alloc(16).toString("base64")},key));
 const target=new Store();assert.equal((await restoreRehearsal(snapshot,key,target)).verified,2);
 await assert.rejects(()=>restoreRehearsal(snapshot,key,target));
});

test("sandbox boundary rejects production and alternate hosts",async()=>{
 const {sandboxRequest,legacyStaffAllowed}=await import("../netlify/lib/sandbox-boundary.mjs");
 const req=new Request("https://payment-testing--cassidyprimeit-sandbox.netlify.app/api/staff/me");
 assert.equal(sandboxRequest(req,"branch-deploy"),true);
 for(const context of ["production","deploy-preview",undefined])assert.equal(sandboxRequest(req,context),false);
 for(const host of ["cassidyprimeit.co.za","cassidyprimeit.netlify.app","cassidyprimeit-sandbox.netlify.app","payment-testing--cassidyprimeit.netlify.app"])assert.equal(sandboxRequest(new Request("https://"+host+"/api/staff/me"),"branch-deploy"),false);
 assert.equal(legacyStaffAllowed(null),false);
 for(const role of ["manager","engineer","commercial"])assert.equal(legacyStaffAllowed({role,mfaEnabled:true}),false);
 assert.equal(legacyStaffAllowed({role:"admin",mfaEnabled:false}),false);
 assert.equal(legacyStaffAllowed({role:"admin",mfaEnabled:true,mustChange:true}),false);
 assert.equal(legacyStaffAllowed({role:"admin",mfaEnabled:true,mustChange:false}),true);
});

test("staff administration rejects absent actor and protects last MFA administrator atomically",async()=>{
 const st=new Store(),id="admin",other="other";
 const a={id,active:true,role:"admin",mustChange:false,mfa:{secret:"synthetic"},version:1};
 await st.set("staff/registry-v1",JSON.stringify({accounts:{[id]:a,[other]:{...a,id:other}},sessions:{}}),{onlyIfNew:true});
 assert.equal((await staff.update(st,{id,action:"state",active:false})).ok,false);
 const results=await Promise.all([staff.update(st,{id:other,action:"state",active:false},{id,version:1}),staff.update(st,{id,action:"state",active:false},{id:other,version:1})]);
 assert.equal(results.filter(r=>r.ok).length,1);
 const remaining=(await staff.list(st)).find(x=>x.active);
 assert.equal((await staff.update(st,{id:remaining.id,action:"role",role:"engineer"},{id:remaining.id,version:1})).ok,false);
 assert.equal((await staff.update(st,{id:remaining.id,action:"reset"},{id:remaining.id,version:1})).ok,false);
});

test("production identity rejects preview, sandbox and mismatched project",async()=>{const {productionIdentity,productionStoreName}=await import("../netlify/lib/production-policy.mjs");const env={CONTEXT:"production",SITE_ID:"expected",CPIT_PRODUCTION_SITE_ID:"expected"},req=new Request("https://cassidyprimeit.co.za/api/staff/me");assert.equal(productionIdentity(req,env),true);assert.equal(productionIdentity(req,{...env,CONTEXT:"branch-deploy"}),false);assert.equal(productionIdentity(req,{...env,SITE_ID:"other"}),false);assert.equal(productionIdentity(req,{}),false);assert.equal(productionIdentity(new Request("https://payment-testing--cassidyprimeit-sandbox.netlify.app/api/staff/me"),env),false);assert.equal(productionStoreName("staff"),"staff-production-v1");assert.throws(()=>productionStoreName("staff-sandbox-v1"));});

test("initial administrator provisioning is single use and concurrent safe",async()=>{const st=new Store(),b={name:"Initial",email:"initial@example.test"};const r=await Promise.all([staff.provisionInitialAdmin(st,b),staff.provisionInitialAdmin(st,b)]);assert.equal(r.filter(x=>x.ok).length,1);assert.equal((await staff.list(st)).length,1);assert.equal((await staff.list(st))[0].mustChange,true);assert.equal((await staff.create(st,{...b,email:"other@example.test",role:"admin"})).ok,false);});
test("production store factory rejects wrong project before opening storage",async()=>{const {productionStore}=await import("../netlify/lib/production-policy.mjs");const req=new Request("https://cassidyprimeit.co.za/api/staff/me"),env={CONTEXT:"production",SITE_ID:"a",CPIT_PRODUCTION_SITE_ID:"a"};let calls=0;const open=o=>{calls++;return o};assert.throws(()=>productionStore(req,{...env,SITE_ID:"b"},"staff",open));assert.equal(calls,0);assert.equal(productionStore(req,env,"staff",open).name,"staff-production-v1");assert.equal(calls,1);});

test("authenticator replacement requires password and old code, preserves old factor until confirmation, revokes sessions and recovery codes",async()=>{
 const st=new Store(),key="synthetic-key",p="synthetic-password-123",email="rotate@example.test";
 const r=await staff.provisionInitialAdmin(st,{name:"Rotate",email});
 const req=l=>new Request("https://example.test",{headers:{cookie:"cpt_staff="+l.token}});
 let l=await staff.login(st,{email,password:r.temporary},key);
 await staff.replacePassword(st,await staff.session(st,req(l)),p);
 l=await staff.login(st,{email,password:p},key);let me=await staff.session(st,req(l));
 const decode=s=>{let bits=0,v=0,bytes=[];for(const c of s){v=(v<<5)|"ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(c);bits+=5;if(bits>=8)bytes.push((v>>>(bits-=8))&255)}return Buffer.from(bytes)};
 const en=await staff.beginMfa(st,me,key),raw=decode(en.secret),step=Math.floor(Date.now()/30000);
 assert.equal((await staff.confirmMfa(st,me,staff.totp(raw,step-1),key)).ok,true);
 l=await staff.login(st,{email,password:p,code:staff.totp(raw,step)},key);me=await staff.session(st,req(l));
 assert.equal((await staff.beginReplacement(st,me,{password:"wrong",code:staff.totp(raw,step+1)},key)).ok,false);
 assert.equal((await staff.beginReplacement(st,me,{password:p,code:staff.totp(raw,step)},key)).ok,false);
 const before=await st.get("staff/registry-v1"),old=before.accounts[me.id].mfa.secret;
 before.accounts[me.id].mfa.recovery=["synthetic-digest"];await st.set("staff/registry-v1",JSON.stringify(before),{});
 const next=await staff.beginReplacement(st,me,{password:p,code:staff.totp(raw,step+1)},key);assert.equal(next.ok,true);
 assert.equal((await st.get("staff/registry-v1")).accounts[me.id].mfa.secret,old);
 assert.equal((await staff.confirmReplacement(st,me,"invalid",key)).ok,false);
 const nr=decode(next.secret);assert.equal((await staff.confirmReplacement(st,me,staff.totp(nr,Math.floor(Date.now()/30000)),key)).ok,true);
 assert.equal(await staff.session(st,req(l)),null);
 const after=(await st.get("staff/registry-v1")).accounts[me.id];assert.notEqual(after.mfa.secret,old);assert.equal(after.mfa.recovery,undefined);assert.equal(after.pendingReplacement,undefined);
 assert.equal((await staff.confirmReplacement(st,me,staff.totp(nr,step),key)).ok,false);
});

test("ticket creation replay and conflicting update preserve atomic audit intent",async()=>{const {ticketCreate,ticketCommit,flushTicketAudit}=await import("../netlify/lib/ticket-integrity.mjs");const st=new Store(),audit=new Store(),make=()=>({id:"CPT-TEST",email:"test@example.test",status:"new"});const r=await Promise.all([ticketCreate(st,make(),{title:"A"},"request"),ticketCreate(st,make(),{title:"A"},"request")]);assert.equal(r.filter(x=>x.ok&&!x.replay).length,1);assert.equal(r.filter(x=>x.replay).length,1);assert.equal((await ticketCreate(st,make(),{title:"B"},"request")).ok,false);const prev=await st.getWithMetadata("CPT-TEST"),a=structuredClone(prev.data),b=structuredClone(prev.data);a.status="resolved";b.status="closed";const w=await Promise.all([ticketCommit(st,a,prev.etag,{who:"a",action:"resolve"}),ticketCommit(st,b,prev.etag,{who:"b",action:"close"})]);assert.equal(w.filter(Boolean).length,1);const saved=await st.get("CPT-TEST");assert.equal(saved.auditOutbox.length,2);await flushTicketAudit(audit,saved);await flushTicketAudit(audit,saved);assert.equal(audit.data.size,2);});

test("ticket reconciliation repairs missing CRM and audit without duplicate links",async()=>{const {reconcileTicket}=await import("../netlify/lib/ticket-integrity.mjs");const c=new Store(),a=new Store(),t={id:"CPT-A",email:"a@example.test",name:"A",created:"2026-01-01",auditOutbox:[{id:"event-a",action:"ticket.created"}]};await Promise.all([reconcileTicket(c,a,t),reconcileTicket(c,a,{...t,id:"CPT-B",auditOutbox:[]})]);await reconcileTicket(c,a,t);assert.deepEqual((await c.get(t.email)).tickets.sort(),["CPT-A","CPT-B"]);assert.equal(a.data.size,1);});

test("bounded reconciliation batch isolates individual failures",async()=>{const {reconcileBatch}=await import("../netlify/lib/ticket-integrity.mjs");const tickets=new Store(),clients=new Store(),audit=new Store();await tickets.set("CPT-A",JSON.stringify({id:"CPT-A",email:"a@example.test",created:"2026-01-01",auditOutbox:[]}),{onlyIfNew:true});const result=await reconcileBatch(tickets,clients,audit,["CPT-A","missing"]);assert.equal(result.ok,1);assert.equal(result.failed,0);});

test("reconciliation checkpoint advances only after successful page and repeats failed page",async()=>{const {reconcilePage}=await import("../netlify/lib/ticket-integrity.mjs");const tickets=new Store(),clients=new Store(),audit=new Store(),checkpoint=new Store();await tickets.set("CPT-A",JSON.stringify({id:"CPT-A",email:"a@example.test",created:"2026-01-01",auditOutbox:[]}),{onlyIfNew:true});const args={tickets,clients,audit,checkpoint,listPage:async cursor=>({keys:["CPT-A"],next:cursor===null?"next":null})};assert.equal((await reconcilePage(args)).advanced,true);assert.equal((await checkpoint.get("reconcile/checkpoint-v1")).cursor,"next");const bad={...args,clients:{getWithMetadata:async()=>{throw Error("offline")}}};assert.equal((await reconcilePage(bad)).advanced,false);assert.equal((await checkpoint.get("reconcile/checkpoint-v1")).cursor,"next");assert.equal((await reconcilePage(args)).advanced,true);assert.equal((await checkpoint.get("reconcile/checkpoint-v1")).cursor,null);});
test("candidate API and scheduled worker retain unconditional activation blocks",async()=>{const {readFile}=await import("node:fs/promises");const a=await readFile(new URL("../netlify/functions/api.mjs",import.meta.url),"utf8"),w=await readFile(new URL("../netlify/functions/reconcile.mjs",import.meta.url),"utf8");assert.ok(a.indexOf('return J({error:"Production candidate is not activated."},503)')<a.indexOf('const open=kind=>productionStore'));assert.ok(w.includes('status:503'));assert.ok(!w.includes("getStore"));});

test("no-code recovery denies absent actor before mutation",async()=>{const st=new Store();assert.equal((await staff.approveRecovery(st,null,{id:"missing",password:"synthetic-password"},"synthetic")).ok,false);assert.equal(st.data.size,0);});

test("dual recovery requires independent fresh approvals and revokes target credentials",async()=>{
 const st=new Store(),k="synthetic-recovery-key",p="synthetic-password-123",decode=s=>{let bits=0,v=0,bytes=[];for(const c of s){v=(v<<5)|"ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(c);bits+=5;if(bits>=8)bytes.push((v>>>(bits-=8))&255)}return Buffer.from(bytes)};
 const enroll=async(r,email)=>{const req=l=>new Request("https://example.test",{headers:{cookie:"cpt_staff="+l.token}});let l=await staff.login(st,{email,password:r.temporary},k);assert.equal((await staff.replacePassword(st,await staff.session(st,req(l)),p)).ok,true);l=await staff.login(st,{email,password:p},k);const me=await staff.session(st,req(l)),en=await staff.beginMfa(st,me,k),raw=decode(en.secret);assert.equal((await staff.confirmMfa(st,me,staff.totp(raw,Math.floor(Date.now()/30000)-1),k)).ok,true);const a=(await st.get("staff/registry-v1")).accounts[me.id];return {me:{id:a.id,version:a.version},raw,email}};
 const first=await enroll(await staff.provisionInitialAdmin(st,{name:"First",email:"first@example.test"}),"first@example.test");
 const second=await enroll(await staff.create(st,{name:"Second",email:"second@example.test",role:"admin"},first.me),"second@example.test");
 const target=await enroll(await staff.create(st,{name:"Target",email:"target@example.test",role:"engineer"},first.me),"target@example.test");
 const body=x=>({id:target.me.id,password:p,reason:"Synthetic verified identity",code:staff.totp(x.raw,Math.floor(Date.now()/30000))});
 assert.equal((await staff.approveRecovery(st,first.me,{...body(first),id:first.me.id},k)).ok,false);
 assert.equal((await staff.approveRecovery(st,first.me,body(first),k)).pending,true);
 assert.equal((await staff.approveRecovery(st,first.me,{...body(first),code:staff.totp(first.raw,Math.floor(Date.now()/30000)+1)},k)).ok,false);
 const result=await Promise.all([staff.approveRecovery(st,second.me,body(second),k),staff.approveRecovery(st,second.me,body(second),k)]);
 assert.equal(result.filter(x=>x.ok&&!x.pending).length,1);
 const a=(await st.get("staff/registry-v1")).accounts[target.me.id];assert.equal(a.mfa,undefined);assert.equal(a.mustChange,true);assert.equal(a.version,target.me.version+1);assert.deepEqual(a.lastRecovery.approvers,[first.me.id,second.me.id]);
});

test("operator plan is encrypted and cannot authorize execution",async()=>{const {sealOperatorPlan,openOperatorPlan}=await import("../netlify/lib/operator-plan.mjs");const k=Buffer.alloc(32,7),p={kind:"final-admin-recovery",siteId:"synthetic",incident:"test",approvers:["a","b"],executionAuthorized:true};assert.throws(()=>sealOperatorPlan({...p,approvers:["a","a"]},k));const e=sealOperatorPlan(p,k);assert.equal(openOperatorPlan(e,k).executionAuthorized,false);assert.throws(()=>openOperatorPlan(e,Buffer.alloc(32,8)));});
test("pagination adapter bounds page and resumes after key",async()=>{const {netlifyTicketPage}=await import("../netlify/lib/reconcile-adapter.mjs");const store={async *list(){yield {blobs:Array.from({length:120},(_,i)=>({key:"CPT-"+String(i).padStart(3,"0")}))}}};const page=netlifyTicketPage(store),a=await page(null),b=await page(a.next);assert.equal(a.keys.length,100);assert.equal(b.keys.length,20);assert.equal((await page(b.next)).next,null);});

test("scheduled runner integrates pagination checkpoint and reconciliation using synthetic stores",async()=>{const {runReconciliation,default:handler}=await import("../netlify/functions/reconcile.mjs");const tickets=new Store(),clients=new Store(),audit=new Store(),checkpoint=new Store();tickets.list=async function*(){yield {blobs:[{key:"CPT-A"}]}};await tickets.set("CPT-A",JSON.stringify({id:"CPT-A",email:"a@example.test",created:"2026-01-01",auditOutbox:[]}),{onlyIfNew:true});assert.equal((await runReconciliation({tickets,clients,audit,checkpoint})).advanced,true);assert.deepEqual((await clients.get("a@example.test")).tickets,["CPT-A"]);assert.equal((await handler()).status,503);});

test("ticket details enforce role, ownership, hours and note visibility",async()=>{const {applyTicketDetails}=await import("../netlify/lib/ticket-details.mjs");const t={staffId:"e",status:"new",created:"2026-01-01T00:00:00Z",hours:1,timeline:[]},sla={high:60},now="2026-01-01T00:01:00Z";assert.equal(applyTicketDetails(t,{hours:1},{id:"other",role:"engineer"},sla,now),false);assert.equal(applyTicketDetails(t,{priority:"high"},{id:"e",role:"engineer"},sla,now),false);assert.equal(applyTicketDetails(t,{hours:25},{id:"e",role:"engineer"},sla,now),false);assert.equal(applyTicketDetails(t,{hours:0.5,note:"private"},{id:"e",role:"engineer"},sla,now),true);assert.equal(t.hours,1.5);assert.equal(t.timeline[0].public,false);assert.equal(applyTicketDetails(t,{priority:"high",note:"public",notePublic:true},{id:"a",role:"admin"},sla,now),true);assert.equal(t.slaDue,"2026-01-01T01:00:00.000Z");assert.equal(t.timeline[1].public,true);});

test("offline final administrator rehearsal is restricted and invalidates old credentials",async()=>{const st=new Store(),r=await staff.provisionInitialAdmin(st,{name:"Synthetic",email:"offline@example.test"}),state=await st.get("staff/registry-v1"),a=state.accounts[r.account.id];a.mustChange=false;a.mfa={secret:"synthetic"};state.sessions={old:{id:a.id,version:a.version,exp:Date.now()+100000}};await st.set("staff/registry-v1",JSON.stringify(state),{});const b={id:a.id,expectedVersion:a.version,incident:"synthetic",approvers:["one","two"],environment:"synthetic-rehearsal"};assert.equal((await staff.rehearseFinalAdminRecovery(st,{...b,environment:"production"})).ok,false);assert.equal((await staff.rehearseFinalAdminRecovery(st,{...b,approvers:["one","one"]})).ok,false);assert.equal((await staff.rehearseFinalAdminRecovery(st,b)).ok,true);const after=await st.get("staff/registry-v1");assert.equal(after.accounts[a.id].mfa,undefined);assert.equal(after.accounts[a.id].mustChange,true);assert.deepEqual(after.sessions,{});assert.equal((await staff.rehearseFinalAdminRecovery(st,b)).ok,false);});

test("operator authorization requires two distinct trusted signing keys and binds operation",async()=>{const {generateKeyPairSync,sign}=await import("node:crypto"),{verifyOperatorAuthorization}=await import("../netlify/lib/operator-authorization.mjs");const a=generateKeyPairSync("ed25519"),b=generateKeyPairSync("ed25519"),now=Date.now(),p={kind:"initial-provision",siteId:"synthetic",incident:"test",name:"Admin",email:"admin@example.test",nonce:"a".repeat(64),issuedAt:now,expiresAt:now+60000};const bytes=Buffer.from(JSON.stringify(["cpit/operator-authorization/v1",p.kind,p.siteId,p.incident,null,null,p.name,p.email,p.nonce,p.issuedAt,p.expiresAt]));const approvals=[{id:"a",signature:sign(null,bytes,a.privateKey).toString("base64")},{id:"b",signature:sign(null,bytes,b.privateKey).toString("base64")}],trust={a:a.publicKey.export({type:"spki",format:"pem"}),b:b.publicKey.export({type:"spki",format:"pem"})};assert.equal(verifyOperatorAuthorization(p,approvals,trust,now),true);assert.equal(verifyOperatorAuthorization({...p,email:"other@example.test"},approvals,trust,now),false);assert.equal(verifyOperatorAuthorization(p,approvals,trust,now+60000),false);assert.equal(verifyOperatorAuthorization(p,[approvals[0],{...approvals[0],id:"b"}],{a:trust.a,b:trust.a},now),false);});

test("signed operator transaction consumes authorization atomically and rejects production",async()=>{const {generateKeyPairSync,sign}=await import("node:crypto"),a=generateKeyPairSync("ed25519"),b=generateKeyPairSync("ed25519"),now=Date.now(),p={kind:"initial-provision",siteId:"synthetic-rehearsal",incident:"test",name:"Admin",email:"signed@example.test",nonce:"b".repeat(64),issuedAt:now,expiresAt:now+60000};const bytes=Buffer.from(JSON.stringify(["cpit/operator-authorization/v1",p.kind,p.siteId,p.incident,null,null,p.name,p.email,p.nonce,p.issuedAt,p.expiresAt])),approvals=[{id:"a",signature:sign(null,bytes,a.privateKey).toString("base64")},{id:"b",signature:sign(null,bytes,b.privateKey).toString("base64")}],trust={a:a.publicKey.export({type:"spki",format:"pem"}),b:b.publicKey.export({type:"spki",format:"pem"})},st=new Store();assert.equal((await staff.executeSignedOperatorRehearsal(st,p,approvals,trust,"production")).ok,false);const results=await Promise.all([1,2].map(()=>staff.executeSignedOperatorRehearsal(st,p,approvals,trust,p.siteId)));assert.equal(results.filter(x=>x.ok).length,1);const state=await st.get("staff/registry-v1");assert.equal(Object.keys(state.accounts).length,1);assert.equal(state.operatorNonces[p.nonce].kind,p.kind);assert.equal((await staff.executeSignedOperatorRehearsal(st,p,approvals,trust,p.siteId)).ok,false);});

test("reconciliation adapter handles unordered pages and duplicate keys",async()=>{const {netlifyTicketPage}=await import("../netlify/lib/reconcile-adapter.mjs"),keys=Array.from({length:125},(_,i)=>"CPT-"+String(i).padStart(3,"0")),page=netlifyTicketPage({async *list(){yield {blobs:keys.slice(100).map(key=>({key}))};yield {blobs:keys.slice(0,101).reverse().map(key=>({key}))};}});const first=await page(null),second=await page(first.next);assert.deepEqual(first.keys,keys.slice(0,100));assert.deepEqual(second.keys,keys.slice(100));assert.deepEqual(await page(second.next),{keys:[],next:null});});
test("signed recovery atomically resets final administrator and consumes nonce",async()=>{const {generateKeyPairSync,sign}=await import("node:crypto"),st=new Store(),r=await staff.provisionInitialAdmin(st,{name:"Synthetic",email:"recovery@example.test"}),state=await st.get("staff/registry-v1"),a=state.accounts[r.account.id];a.mustChange=false;a.mfa={secret:"synthetic"};state.sessions={old:{id:a.id,version:a.version,exp:Date.now()+100000}};await st.set("staff/registry-v1",JSON.stringify(state),{});const x=generateKeyPairSync("ed25519"),y=generateKeyPairSync("ed25519"),now=Date.now(),p={kind:"final-admin-recovery",siteId:"synthetic-rehearsal",incident:"test",targetId:a.id,expectedVersion:a.version,nonce:"c".repeat(64),issuedAt:now,expiresAt:now+60000},bytes=Buffer.from(JSON.stringify(["cpit/operator-authorization/v1",p.kind,p.siteId,p.incident,p.targetId,p.expectedVersion,null,null,p.nonce,p.issuedAt,p.expiresAt])),approvals=[{id:"x",signature:sign(null,bytes,x.privateKey).toString("base64")},{id:"y",signature:sign(null,bytes,y.privateKey).toString("base64")}],trust={x:x.publicKey.export({type:"spki",format:"pem"}),y:y.publicKey.export({type:"spki",format:"pem"})};const results=await Promise.all([1,2].map(()=>staff.executeSignedOperatorRehearsal(st,p,approvals,trust,p.siteId)));assert.equal(results.filter(v=>v.ok).length,1);const after=await st.get("staff/registry-v1");assert.equal(after.accounts[a.id].version,a.version+1);assert.equal(after.accounts[a.id].mfa,undefined);assert.deepEqual(after.sessions,{});assert.equal(after.operatorNonces[p.nonce].target,a.id);});
