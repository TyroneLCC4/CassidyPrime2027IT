import test from "node:test";
import assert from "node:assert/strict";
import * as c from "../netlify/lib/ai-commercial.mjs";
import {serviceQuoteAccepted,serviceQuoteVersion} from "../netlify/lib/service-quote.mjs";
import {rehearseLivePayment} from "../netlify/lib/production-payment.mjs";
import {paramString,signature} from "../netlify/lib/payfast.mjs";
import {ticketCreate,ticketCommit,reconcileTicket} from "../netlify/lib/ticket-integrity.mjs";

class Store{
 constructor(data){this.records=new Map(data?[["commercial/registry-v1",{data:structuredClone(data),etag:"0"}]]:[]);this.seq=0}
 async get(k){return structuredClone(this.records.get(k)?.data??null)}
 async getWithMetadata(k){return structuredClone(this.records.get(k)??null)}
 async set(k,v,options){const old=this.records.get(k);if(old?options?.onlyIfMatch!==old.etag:options?.onlyIfNew!==true)return {modified:false};this.records.set(k,{data:JSON.parse(v),etag:String(++this.seq)});return {modified:true}}
}
const cid="a".repeat(24),mid="b".repeat(24),other="c".repeat(24),otherMember="d".repeat(24),support="e".repeat(24),oid="f".repeat(24);
const now=new Date("2026-12-17T09:00:00Z"),later=new Date("2026-12-18T10:00:00Z"),admin={role:"admin",id:"a".repeat(32)},manager={role:"manager",id:"manager"},engineer={role:"engineer",id:"engineer-1",name:"Synthetic Engineer"};
const account=(company=cid,member=mid,role="billing")=>({company:{id:company},member:{id:member,role}});
const state=()=>({companies:{[cid]:{id:cid,name:"Synthetic Co",suspended:false},[other]:{id:other,name:"Other Co",suspended:false}},members:{[mid]:{id:mid,companyId:cid,role:"billing",revoked:false,expires:"2027-01-01T00:00:00Z"},[otherMember]:{id:otherMember,companyId:other,role:"billing",revoked:false,expires:"2027-01-01T00:00:00Z"},[support]:{id:support,companyId:cid,role:"support",revoked:false,expires:"2027-01-01T00:00:00Z"}},orders:{[oid]:{id:oid,kind:"service",companyId:cid,serviceType:"remote",summary:"Synthetic request",state:"requested",created:now.toISOString()}},costs:{}});
const registry=st=>st.get("commercial/registry-v1");
const quote=async st=>{const q=await c.quoteService(st,{id:oid,scope:"Synthetic troubleshooting",amountCents:65000,actor:admin.id},now);assert.ok(q.ok);return serviceQuoteVersion(q.order)};
const accept=(st,version,a=account())=>c.acceptServiceQuote(st,a,{id:oid,version,accepted:true},now);
const pay={id:oid,reference:"SYNTH-001",verified:true,amountCents:65000,actor:admin.id};
const merchant={merchantId:"10000100",merchantKey:"synthetic",passphrase:"synthetic"};

test("Exact service quote acceptance blocks all three new payment paths until recorded",async()=>{
 const st=new Store(state()),version=await quote(st);
 assert.equal((await c.confirmOrder(st,pay,now)).ok,false);
 assert.equal((await c.beginSandbox(st,account(),{id:oid},now)).ok,false);
 const before={environment:"synthetic",registry:await registry(st)};
 assert.equal((await rehearseLivePayment({fixture:before,merchant,account:account(),id:oid,mode:"checkout",now})).ok,false);
 assert.ok((await accept(st,version)).ok);
 assert.equal((await c.confirmOrder(st,{...pay,amountCents:64999},now)).ok,false);
 assert.ok((await c.confirmOrder(st,pay,now)).ok);
 assert.equal((await registry(st)).orders[oid].state,"confirmed");
});

test("Billing authority, company ownership, expiry, stale version and explicit consent enforced",async()=>{
 const st=new Store(state()),version=await quote(st);
 assert.equal((await accept(st,version,account(other,otherMember))).ok,false);
 assert.equal((await accept(st,version,account(cid,support,"support"))).ok,false);
 assert.equal((await accept(st,version,account(cid,support,"billing"))).ok,false);
 assert.equal((await accept(st,version,account(cid,otherMember))).ok,false);
 assert.equal((await accept(st,"0".repeat(64))).ok,false);
 assert.equal((await c.acceptServiceQuote(st,account(),{id:oid,version,accepted:false},now)).ok,false);
 assert.equal((await c.acceptServiceQuote(st,account(),{id:oid,version,accepted:true},new Date("2027-02-01T00:00:00Z"))).ok,false);
 const s=await registry(st);s.members[mid].revoked=true;const prev=await st.getWithMetadata("commercial/registry-v1");await st.set("commercial/registry-v1",JSON.stringify(s),{onlyIfMatch:prev.etag});
 assert.equal((await accept(st,version)).ok,false);
});

test("Acceptance is atomic, replay-safe, immutable and cannot authorize changed commercial terms",async()=>{
 const st=new Store(state()),version=await quote(st);
 const results=await Promise.all([accept(st,version),accept(st,version)]);
 assert.ok(results.every(x=>x.ok));assert.equal(results.filter(x=>x.replay).length,1);
 const s=await registry(st),record=s.orders[oid].quoteAcceptance;
 assert.equal(record.snapshot.scope,"Synthetic troubleshooting");assert.equal(record.snapshot.amountCents,65000);assert.ok(serviceQuoteAccepted(s.orders[oid]));
 const view=await c.clientView(st,account());assert.equal(view.orders[0].serviceQuote.accepted,true);assert.equal(view.orders[0].quoteAcceptance,undefined);
 assert.equal(view.orders[0].serviceQuote.memberId,undefined);
 assert.equal((await c.clientView(st,account(other,otherMember))).orders.length,0);
 assert.equal((await c.adminView(st,now)).orders[0].serviceQuote.accepted,true);
 s.orders[oid].scope="Changed scope";const prev=await st.getWithMetadata("commercial/registry-v1");await st.set("commercial/registry-v1",JSON.stringify(s),{onlyIfMatch:prev.etag});
 assert.equal(serviceQuoteAccepted(s.orders[oid]),false);assert.equal((await accept(st,serviceQuoteVersion(s.orders[oid]))).ok,false);
 assert.equal((await c.confirmOrder(st,pay,now)).ok,false);
 assert.equal((await c.beginSandbox(st,account(),{id:oid},now)).ok,false);
 assert.deepEqual((await registry(st)).orders[oid].quoteAcceptance,record);
});

test("Accepted service survives simulated live checkout, settlement and independent reconciliation",async()=>{
 const st=new Store(state()),version=await quote(st);assert.ok((await accept(st,version)).ok);
 const fixture={environment:"synthetic",registry:await registry(st)};
 const args={fixture,merchant,account:account(),id:oid,now};
 const started=await rehearseLivePayment({...args,mode:"checkout"});assert.ok(started.ok);assert.equal(started.action,"https://synthetic.invalid/checkout");
 const str=paramString(Object.entries({merchant_id:merchant.merchantId,m_payment_id:oid,pf_payment_id:"123",payment_status:"COMPLETE",amount_gross:"650.00"}));
 const notice={...args,fixture:started.fixture,mode:"notification",raw:str+"&signature="+signature(str,merchant.passphrase),sourceVerified:true,serverVerified:true};
 assert.equal((await rehearseLivePayment({...notice,serverVerified:false})).ok,false);
 const paid=await rehearseLivePayment(notice);assert.ok(paid.ok);
 const review={...args,fixture:paid.fixture,mode:"reconcile",actor:admin,review:{id:oid,verified:true,reference:"123",amountCents:65000,statementReference:"SYNTH-STMT-01"}};
 const confirmed=await rehearseLivePayment(review);assert.ok(confirmed.ok);assert.equal(confirmed.fixture.registry.orders[oid].state,"confirmed");assert.ok(serviceQuoteAccepted(confirmed.fixture.registry.orders[oid]));
 const changed=structuredClone(paid.fixture);changed.registry.orders[oid].scope="Changed scope";
 assert.equal((await rehearseLivePayment({...review,fixture:changed})).ok,false);
});

test("Linked ticket to quote to synthetic payment to engineer to customer report and statement",async()=>{
 const s=state();s.orders={};const st=new Store(s),tickets=new Store(),clients=new Store(),audit=new Store();
 const t={id:"CPT-SYNTHETIC",email:"fixture@example.test",name:"Synthetic",title:"Synthetic issue",status:"new",created:now.toISOString()};
 assert.ok((await ticketCreate(tickets,t,{title:t.title},"fixed")).ok);
 assert.ok((await c.linkTicket(st,{companyId:cid,ticketId:t.id,actor:admin.id},now)).ok);
 assert.ok((await c.linkTicket(st,{companyId:cid,ticketId:t.id,actor:"other"},later)).replay);
 const linked=await c.ticketService(st,manager,t,{summary:"Synthetic follow-up",serviceType:"remote"},now);assert.ok(linked.ok);
 const orderId=linked.order.id;
 assert.equal((await c.ticketService(st,manager,t,{summary:"Duplicate",serviceType:"remote"},now)).ok,false);
 assert.equal((await c.linkTicket(st,{companyId:cid,ticketId:t.id,unlink:true},now)).ok,false);
 assert.equal((await c.linkTicket(st,{companyId:other,ticketId:t.id},now)).ok,false);
 const q=await c.quoteService(st,{id:orderId,scope:"Synthetic follow-up",amountCents:65000,actor:admin.id},now);assert.ok(q.ok);
 assert.ok((await c.acceptServiceQuote(st,account(),{id:orderId,version:serviceQuoteVersion(q.order),accepted:true},now)).ok);
 assert.equal((await c.clientView(st,account())).orders[0].sourceTicketId,t.id);
 assert.ok((await c.beginSandbox(st,account(),{id:orderId},now)).ok);
 assert.equal((await c.completeSandbox(st,{id:orderId,amountCents:64999,reference:"SYNTH-REF"})).ok,false);
 assert.ok((await c.completeSandbox(st,{id:orderId,amountCents:65000,reference:"SYNTH-REF"})).ok);
 assert.ok((await c.saveAvailability(st,manager,{days:Array.from({length:7},()=>[["08:00","17:00"]]),blocks:[],travel:0,skills:["Remote"]},engineer,now)).ok);
 const assign={id:orderId,step:"assign",start:"2026-12-18T10:00",duration:60};
 assert.ok((await c.staffJobAction(st,manager,assign,engineer,now)).ok);
 const act=(me,step,extra={})=>c.staffJobAction(st,me,{id:orderId,step,...extra},null,later);
 assert.equal((await act(engineer,"start")).ok,false);
 assert.equal((await act({...engineer,id:"other"},"accept")).ok,false);
 assert.ok((await act(engineer,"accept")).ok);assert.ok((await act(engineer,"start")).ok);
 assert.equal((await act(engineer,"complete")).ok,false);
 assert.ok((await act(engineer,"time",{minutes:60,note:"Internal synthetic note"})).ok);
 assert.ok((await act(engineer,"complete")).ok);
 assert.ok((await act(engineer,"report",{summary:"Synthetic service completed",outcome:"resolved"})).ok);
 assert.equal((await c.respondServiceReport(st,account(other,otherMember),{id:orderId,decision:"accepted"},later)).ok,false);
 assert.equal((await c.sandboxStatement(st,admin,{id:orderId},later)).ok,false);
 assert.ok((await c.respondServiceReport(st,account(),{id:orderId,decision:"accepted"},later)).ok);
 assert.equal((await c.respondServiceReport(st,account(),{id:orderId,decision:"accepted"},later)).ok,false);
 const statement=await c.sandboxStatement(st,admin,{id:orderId},later);assert.ok(statement.ok);assert.equal(statement.statement.notTaxInvoice,true);
 const rec=await tickets.getWithMetadata(t.id);assert.ok(await ticketCommit(tickets,{...rec.data,status:"resolved"},rec.etag,{who:"synthetic",action:"ticket.resolved"}));
 const resolved=await tickets.get(t.id);await reconcileTicket(clients,audit,resolved);await reconcileTicket(clients,audit,resolved);
 assert.equal((await clients.get(t.email)).tickets.length,1);
 const view=await c.clientView(st,account());assert.equal(view.orders[0].job.report.response.decision,"accepted");assert.equal(view.orders[0].job.entries,undefined);assert.equal(view.orders[0].sandboxReference,undefined);
 assert.equal((await c.adminView(st,later)).revenueCents,0);
});
