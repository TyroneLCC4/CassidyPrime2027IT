import {applyTicketDetails} from "../lib/ticket-details.mjs";
import * as staff from "../lib/staff.mjs";
import {legacyStaffAllowed} from "../lib/sandbox-boundary.mjs";
import {productionIdentity,productionStore} from "../lib/production-policy.mjs";
import * as payfast from "../lib/payfast.mjs";
import * as livePayment from "../lib/production-payment.mjs";
import {commercialPublicationEnabled} from "../lib/commercial-publication.mjs";
import * as commercial from "../lib/ai-commercial.mjs";
import * as meter from "../lib/ai-meter.mjs";
import {handleTriage} from "../lib/triage-service.mjs";
import { getStore } from "@netlify/blobs";
import { ticketCreate, ticketCommit, flushTicketAudit, reconcileTicket } from "../lib/ticket-integrity.mjs";
import { createHmac, timingSafeEqual, randomUUID } from "node:crypto";
export const config = { path: "/api/*" };

const J = (d, s = 200, h = {}) => new Response(JSON.stringify(d), { status: s, headers: { "content-type": "application/json", "cache-control": "no-store", ...h } });

const STATUSES = ["new", "in_progress", "resolved", "reopened", "closed"];
const SLA = { P1: 30, P2: 120, P3: 480, P4: 1440 };
const clip = (v, n) => String(v ?? "").trim().slice(0, n);
const secret = () => { const s = process.env.SESSION_SECRET; if (!s || s.length < 16) throw new Error("SESSION_SECRET env var (16+ chars) is not set"); return s; };
const sign = p => { const b = Buffer.from(JSON.stringify(p)).toString("base64url"); return b + "." + createHmac("sha256", secret()).update(b).digest("base64url"); };
const verify = t => { try { const [b, m] = t.split("."); const e = createHmac("sha256", secret()).update(b).digest("base64url"); if (m.length !== e.length || !timingSafeEqual(Buffer.from(m), Buffer.from(e))) return null; const p = JSON.parse(Buffer.from(b, "base64url")); return p.exp > Date.now() ? p : null; } catch { return null; } };
const same = (a, b) => { const k = "cpt"; return timingSafeEqual(createHmac("sha256", k).update(String(a)).digest(), createHmac("sha256", k).update(String(b)).digest()); };
const adminOf = req => { const m = (req.headers.get("cookie") || "").match(/cpt_s=([^;]+)/); return m ? verify(m[1]) : null; };
export default async (req) => {
  try {
    const r = new URL(req.url).pathname.replace(/^\/api\/?/, "").replace(/\/$/, ""), p = r.split("/"), m = req.method;
    return J({error:"Production candidate is not activated."},503);
    if(!productionIdentity(req,process.env))return J({error:"Not found."},404);
    const open=kind=>productionStore(req,process.env,kind,getStore);
    const T=()=>open("tickets"),C=()=>open("clients"),A=()=>open("audit"),R=()=>open("ratelimit");
const audit = (who, action, target, detail = "") => { const at = new Date().toISOString(); return A().setJSON(`${at}_${randomUUID().slice(0, 6)}`, { at, who, action, target, detail }); };

async function limited(req, bucket, max, windowMs, peek = false) {
  const ip = req.headers.get("x-nf-client-connection-ip") || req.headers.get("x-forwarded-for") || "local";
  const key = `${bucket}_${ip}`.replace(/[^\w.-]/g, "_"), now = Date.now();
  let r = await R().get(key, { type: "json" });
  if (!r || now - r.start > windowMs) r = { n: 0, start: now };
  if (r.n >= max) return true;
  if (!peek) { r.n++; await R().setJSON(key, r); }
  return false;
}
const bump = async (req, bucket, windowMs) => {
  const ip = req.headers.get("x-nf-client-connection-ip") || req.headers.get("x-forwarded-for") || "local";
  const key = `${bucket}_${ip}`.replace(/[^\w.-]/g, "_"), now = Date.now();
  let r = await R().get(key, { type: "json" });
  if (!r || now - r.start > windowMs) r = { n: 0, start: now };
  r.n++; await R().setJSON(key, r);
};

const pub = t => ({ id: t.id, status: t.status, priority: t.priority, category: t.category, title: t.title, name: t.name, company: t.company, location: t.location, created: t.created, updated: t.updated, slaDue: t.slaDue, resolvedAt: t.resolvedAt, reopenCount: t.reopenCount || 0, csat: t.csat || null, assignee: t.assignee || "", timeline: (t.timeline || []).filter(e => e.public) });
const getTicket = async id => T().get(clip(id, 30).toUpperCase(), { type: "json" });


    if(p[0]==="admin"&&m!=="GET"&&!meter.originOK(req))return J({error:"Invalid origin."},403);
    // Legacy shared credentials and cookies are not accepted by the candidate.
    if(p[0]==="admin")return J({error:"Legacy administration retired. Use the individual staff workspace."},410);
    const body = async () => (m === "GET" ? {} : await req.json().catch(() => ({})));

    // Separate staff boundary; never issue an unrestricted legacy admin cookie.
    if(p[0]==="staff"){
      const store=open("staff");
      if(m!=="GET"&&!meter.originOK(req))return J({error:"Invalid origin."},403);
      if(r==="staff/login"&&m==="POST"){
        const b=await body(),accountBucket="staff-account-"+createHmac("sha256",secret()).update(clip(b.email,120).toLowerCase()).digest("hex");
        const networkBucket="network-"+createHmac("sha256",secret()).update(req.headers.get("x-nf-client-connection-ip")||"unknown").digest("hex");
        if(!await staff.throttle(store,networkBucket,20)||!await staff.throttle(store,accountBucket,5))return J({error:"Too many attempts."},429);
        const result=await staff.login(store,b,secret());if(!result.ok)return J(result,401);
        await audit(result.account.id,"staff.login",result.account.id);
        return J({account:result.account},200,{"set-cookie":staff.cookie(result.token)});
      }
      if(r==="staff/logout"&&m==="POST"){await staff.logout(store,req);return J({ok:true},200,{"set-cookie":staff.cookie()})}
      const me=await staff.session(store,req);
      if(r==="staff/me"&&m==="GET")return me?J({account:me}):J({error:"Not signed in."},401);
      if(r==="staff/password"&&m==="POST"){if(!me)return J({error:"Not signed in."},401);const b=await body(),result=await staff.replacePassword(store,me,b.password);return J(result,result.ok?200:400,result.ok?{"set-cookie":staff.cookie()}:{});}
      if(r==="staff/mfa/enroll"&&m==="POST"){if(!me||me.mustChange)return J({error:"Sign in first."},403);const result=await staff.beginMfa(store,me,secret());return J(result,result.ok?200:400)}
      if(r==="staff/mfa/confirm"&&m==="POST"){if(!me||me.mustChange)return J({error:"Sign in first."},403);if(!await staff.throttle(store,"mfa-"+me.id,5))return J({error:"Too many attempts."},429);const b=await body(),result=await staff.confirmMfa(store,me,b.code,secret());if(result.ok)await audit(me.id,"staff.mfa.enrolled",me.id);return J(result,result.ok?200:400,result.ok?{"set-cookie":staff.cookie()}:{});}
      if(["staff/mfa/replace/begin","staff/mfa/replace/confirm"].includes(r)&&m==="POST"){if(!me||me.mustChange||!me.mfaEnabled)return J({error:"MFA staff session required."},403);if(!await staff.throttle(store,"replace-"+me.id,5))return J({error:"Too many attempts."},429);const b=await body(),confirm=r.endsWith("/confirm"),result=confirm?await staff.confirmReplacement(store,me,b.code,secret()):await staff.beginReplacement(store,me,b,secret());if(result.ok&&confirm)await audit(me.id,"staff.mfa.replaced",me.id);return J(result,result.ok?200:400,result.ok&&confirm?{"set-cookie":staff.cookie()}:{});}
      if(r==="staff/mfa/recovery"&&m==="POST"){if(!me||me.mustChange||!me.mfaEnabled)return J({error:"MFA staff session required."},403);if(!await staff.throttle(store,"recovery-"+me.id,5))return J({error:"Too many attempts."},429);const result=await staff.recoveryCodes(store,me,await body(),secret());if(result.ok)await audit(me.id,"staff.mfa.recovery.generated",me.id);return J(result,result.ok?200:400);}
      if(r==="staff/accounts"){
        if(!legacyStaffAllowed(me))return J({error:"Individual MFA administrator access required."},403);
        if(m==="GET")return J(await staff.list(store));
        if(m==="POST"){const b=await body(),result=b.action==="create"?await staff.create(store,b,me):await staff.update(store,b,me);if(result.ok)await audit(me.id,"staff."+b.action,result.account.id);return J(result,result.ok?200:400);}
      }
      if(!me||me.mustChange||!me.mfaEnabled)return J({error:"Staff sign-in, password replacement and MFA enrollment required."},403);
      if(r==="staff/ai-passes"&&m==="POST"&&me.role==="admin"){if(!meter.enabled())return J({error:"Metering disabled."},503);const b=await body(),cs=meter.storeFor(req);if(b.action==="revoke"){const ok=await meter.revoke(cs,String(b.id||""));if(ok)await audit(me.id,"ai.pass.revoked",String(b.id));return J({ok:!!ok},ok?200:404);}if(b.action!=="issue")return J({error:"Unknown action."},400);if(process.env.CPIT_AI_PASS_ISSUANCE_ENABLED!=="true")return J({error:"Pass issuance requires commercial activation approval."},503);const pass=await meter.issue(cs,b.plan);if(!pass)return J({error:"Unknown access plan."},400);await audit(me.id,"ai.pass.issued",String(pass.id||""),b.plan);return J(pass,201);}
      if(r==="staff/ai-usage"&&m==="GET"&&me.role==="admin")return J(await meter.report(meter.storeFor(req)));
      if(r==="staff/recovery/approve"&&m==="POST"&&me.role==="admin"){if(!await staff.throttle(store,"recovery-approval-"+me.id,5))return J({error:"Too many attempts."},429);const b=await body(),result=await staff.approveRecovery(store,me,b,secret());if(result.ok)await audit(me.id,result.pending?"staff.recovery.requested":"staff.recovery.approved",b.id);return J(result,result.ok?200:400);}
      if(r==="staff/clients"&&m==="GET"&&me.role==="admin"){const {blobs}=await C().list();return J((await Promise.all(blobs.map(b=>C().get(b.key,{type:"json"})))).filter(Boolean));}
      if(r==="staff/audit"&&m==="GET"&&me.role==="admin"){const {blobs}=await A().list();const rows=(await Promise.all(blobs.map(b=>A().get(b.key,{type:"json"})))).filter(Boolean);return J(rows.sort((x,y)=>String(y.at).localeCompare(String(x.at))).slice(0,200));}
      if(r==="staff/ticket-reconcile"&&m==="POST"&&me.role==="admin"){const b=await body(),t=await getTicket(b.id);if(!t)return J({error:"Ticket not found."},404);await reconcileTicket(C(),A(),t);return J({ok:true});}
      if(r==="staff/tickets"&&["admin","manager","engineer"].includes(me.role)){
        const ts=open("tickets");
        const view=t=>({id:t.id,title:t.title,description:t.description,status:t.status,priority:t.priority,company:t.company,assignee:t.assignee,staffId:t.staffId,timeline:t.timeline,hours:t.hours});
        if(m==="GET"){const {blobs}=await ts.list({prefix:"CPT-"});const rows=(await Promise.all(blobs.map(x=>ts.get(x.key,{type:"json"})))).filter(t=>t&&(me.role!=="engineer"||t.staffId===me.id));return J(rows.map(view));}
        if(m==="POST"){
          const b=await body();if(typeof b.id!=="string"||!/^CPT-[A-Z0-9-]{1,26}$/.test(b.id))return J({error:"Ticket unavailable."},404);
          if(b.action==="service"){if(me.role==="engineer")return J({error:"Forbidden."},403);if(!commercial.enabled()||!meter.enabled())return J({error:"Commercial pilot disabled."},503);const t=await ts.get(b.id,{type:"json"});if(!t)return J({error:"Ticket unavailable."},404);const result=await commercial.ticketService(meter.storeFor(req),me,t,b);if(result.ok)await audit(me.id,"staff.ticket.service",t.id);return J(result,result.ok?201:400);}
          let engineer=null;if(b.action==="assign"){if(me.role==="engineer")return J({error:"Forbidden."},403);engineer=(await staff.list(store)).find(x=>x.id===b.engineerId&&x.active&&!x.mustChange&&x.role==="engineer");if(!engineer)return J({error:"Select an active engineer."},400);}
          for(let i=0;i<8;i++){const prev=await ts.getWithMetadata(b.id,{type:"json",consistency:"strong"}),t=prev?.data;if(!t||(me.role==="engineer"&&t.staffId!==me.id))return J({error:"Ticket unavailable."},404);
          const now=new Date().toISOString();t.timeline??=[];
          if(b.action==="assign"){t.staffId=engineer.id;t.assignee=engineer.name;t.timeline.push({at:now,by:me.id,public:true,text:"Assigned to "+engineer.name});}
          else if(b.action==="details"){if(!applyTicketDetails(t,b,me,SLA,now))return J({error:"Invalid ticket details."},400);}
          else if(b.action==="update"){if(!["in_progress","resolved"].includes(b.status)||!["new","reopened","in_progress"].includes(t.status)||!clip(b.note,2000))return J({error:"Invalid ticket update."},400);t.status=b.status;if(b.status==="resolved")t.resolvedAt=now;t.timeline.push({at:now,by:me.id,public:false,text:clip(b.note,2000)});t.timeline.push({at:now,by:me.id,public:true,text:"Status changed to "+b.status.replace("_"," ")});}
          else return J({error:"Unknown action."},400);
          t.updated=now;if(await ticketCommit(ts,t,prev.etag,{who:me.id,action:"staff.ticket."+b.action})){await flushTicketAudit(A(),t);return J(view(t));}}
          return J({error:"Ticket changed; retry."},409);
        }
      }
      if(r==="staff/commercial"&&["admin","commercial"].includes(me.role)){
        if(!commercial.enabled()||!meter.enabled())return J({error:"Commercial pilot disabled."},503);
        const cs=meter.storeFor(req);
        if(m==="GET"){const view=await commercial.adminView(cs);return J({...view,commercialPublicationEnabled:commercialPublicationEnabled(),livePaymentsEnabled:livePayment.productionPaymentEnabled(req,process.env),paymentReview:me.role==="admin"?livePayment.paymentReviewQueue(await cs.get("commercial/registry-v1",{type:"json",consistency:"strong"})):[]});}
        if(m==="POST"){const b=await body();b.actor=me.id;
          if(b.action==="linkTicket"){if(typeof b.ticketId!=="string"||!/^CPT-[A-Za-z0-9-]+$/.test(b.ticketId)||!await getTicket(b.ticketId))return J({error:"Ticket not found."},404);const result=await commercial.linkTicket(cs,b);if(result.ok)await audit(me.id,b.unlink===true?"crm.unlink":"crm.link",b.ticketId,b.companyId);return J(result,result.ok?200:400);}
          if(["confirm","reconcileLive"].includes(b.action)&&!commercialPublicationEnabled())return J({error:"Commercial publication approval required."},503);
          if(b.action==="reconcileLive"){if(me.role!=="admin")return J({error:"Forbidden."},403);const result=await livePayment.reconcileLockedLivePayment({req,env:process.env,open:getStore,actor:me,review:b});if(result.ok&&!result.replay)await audit(me.id,"payment.reconciled",b.id);return J(result,result.ok?200:409);}
          const actions={sandboxCost:()=>commercial.recordSandboxCost(cs,me,b),statement:()=>commercial.sandboxStatement(cs,me,b),quote:()=>commercial.quoteOrder(cs,b),quoteService:()=>commercial.quoteService(cs,b),confirm:()=>commercial.confirmOrder(cs,b),cancel:()=>commercial.cancelOrder(cs,b),company:()=>commercial.createCompany(cs,b,meter.plans),companyState:()=>commercial.setCompany(cs,b),member:()=>commercial.issueMember(cs,b),revoke:()=>commercial.revokeMember(cs,b),cost:()=>commercial.recordCost(cs,b)};
          if(!Object.hasOwn(actions,b.action))return J({error:"Forbidden action."},403);
          const result=await actions[b.action]();if(result.ok)await audit(me.id,"staff.commercial."+b.action,clip(b.id||b.companyId,100));return J(result,result.ok?200:400);
        }
      }
      if(["staff/availability","staff/recommend"].includes(r)&&["admin","manager","engineer"].includes(me.role)){
        const engineers=(await staff.list(store)).filter(x=>x.active&&!x.mustChange&&x.role==="engineer"),cs=meter.storeFor(req);
        if(r==="staff/availability"&&m==="GET")return J(await commercial.availabilityView(cs,me,engineers));
        if(me.role==="engineer")return J({error:"Forbidden."},403);
        if(m==="POST"){const b=await body();if(r==="staff/recommend")return J(await commercial.recommendStaff(cs,engineers,b));
          const result=await commercial.saveAvailability(cs,me,b,engineers.find(x=>x.id===b.id));if(result.ok)await audit(me.id,"staff.availability",b.id);return J(result,result.ok?200:400);}
      }
      if(r==="staff/jobs"&&m==="GET"&&["admin","manager","engineer"].includes(me.role))return J(await commercial.staffJobs(meter.storeFor(req),me));
      if(r==="staff/engineers"&&m==="GET"&&["admin","manager"].includes(me.role))return J((await staff.list(store)).filter(x=>x.active&&!x.mustChange&&x.role==="engineer").map(({id,name})=>({id,name})));
      if(r==="staff/jobs"&&m==="POST"&&["admin","manager","engineer"].includes(me.role)){
        const b=await body();let engineer=null;
        if(["assign","reschedule","linkLegacy"].includes(b.step)){if(me.role==="engineer")return J({error:"Forbidden."},403);engineer=(await staff.list(store)).find(x=>x.id===b.engineerId&&x.active&&!x.mustChange&&x.role==="engineer");if(!engineer)return J({error:"Select an active engineer."},400);}
        const result=await commercial.staffJobAction(meter.storeFor(req),me,b,engineer);
        if(result.ok)await audit(me.id,"staff.job."+b.step,b.id);
        return J(result,result.ok?200:400);
      }
      return J({error:"Not found."},404);
    }
    // ---------- PUBLIC ----------

    if (r === "ai/access" && ["GET","POST","DELETE"].includes(m)) {
      if(m!=="GET"&&!meter.originOK(req))return J({error:"Invalid origin."},403);
      if(m==="DELETE")return J({ok:true},200,{"set-cookie":meter.sessionCookie("",true)});
      if (!meter.enabled()) return J({enabled:false,error:"Metered AI is not enabled yet. Self-help and human support remain available."},503);
      const store=meter.storeFor(req);
      if(m==="POST"){
        const b=await body(),token=typeof b.token==="string"?b.token.trim():"";
        const a=token.startsWith("co.")?await commercial.authenticate(store,token,meter.plans):await meter.validateToken(store,token);
        if(!a)return J({error:"Access pass is invalid, expired or revoked."},401);
        return J({ok:true},200,{"set-cookie":meter.sessionCookie(token)});
      }
      const a=await meter.access(store,req);
      if(!a)return J({error:"Access pass has expired or been revoked. Sign out of paid access to use free support."},401);
      return J({enabled:true,...await meter.status(store,a)});
    }

    if(r==="payfast/itn"&&m==="POST"){
      const live=livePayment.liveMerchantConfig(req,process.env);
      if(live){if(!req.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded"))return J({error:"Invalid notification."},400);const result=await livePayment.completeLockedLivePayment({req,env:process.env,open:getStore,merchant:live,raw:await req.text()});return J(result,result.ok?200:409);}
      const c=payfast.config(req);
      if(!c||!commercial.enabled()||!meter.enabled())return J({error:"Sandbox payments disabled."},503);
      const diagnostic=code=>console.info("[PayFast sandbox ITN]",code);
      if(!req.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded")){diagnostic("ITN_INVALID_CONTENT_TYPE");return J({error:"Invalid notification."},400);}
      const n=payfast.parseNotification(await req.text(),c,diagnostic);
      if(!n)return J({error:"Notification verification failed."},400);
      if(!await payfast.sourceValid(req,undefined,diagnostic)){diagnostic("ITN_SOURCE_IP_REJECTED");return J({error:"Notification verification failed."},400);}
      if(!await payfast.serverValid(n.str)){diagnostic("ITN_SERVER_VALIDATION_FAILED");return J({error:"Notification verification failed."},400);}
      const result=await commercial.completeSandbox(meter.storeFor(req),n);
      diagnostic(result.ok?"ITN_VERIFIED_SUCCESS":"ITN_ORDER_RECONCILIATION_FAILED");return J(result,result.ok?200:409);
    }
    if ((r === "ai/account" && m === "GET") || (["ai/account/request","ai/account/service","ai/account/checkout","ai/account/appointment","ai/account/report","ai/account/accept-quote"].includes(r) && m === "POST")) {
      if(!commercial.enabled()||!meter.enabled())return J({error:"Company AI accounts are not enabled yet."},503);
      if(m==="POST"&&!meter.originOK(req))return J({error:"Invalid origin."},403);
      const store=meter.storeFor(req),a=await meter.access(store,req);
      if(!a?.company)return J({error:"Sign in with your company access credential."},401);
      if(m==="GET")return J({...await commercial.clientView(store,a),allowance:await meter.status(store,a),commercialPublicationEnabled:commercialPublicationEnabled(),sandboxEnabled:!!payfast.config(req),livePaymentsEnabled:!!livePayment.liveMerchantConfig(req,process.env)});
      const b=await body();
      if(r==="ai/account/accept-quote"){
        if(!commercialPublicationEnabled())return J({error:"Commercial publication approval required."},503);
        const result=await commercial.acceptServiceQuote(store,a,b);return J(result,result.ok?200:409);
      }
      if(r==="ai/account/checkout"){
        if(!commercialPublicationEnabled())return J({error:"Commercial publication approval required."},503);
        const live=livePayment.liveMerchantConfig(req,process.env);if(live){const result=await livePayment.beginLockedLiveCheckout({req,env:process.env,open:getStore,account:a,id:b.id,merchant:live});return J(result,result.ok?200:409);}
        const c=payfast.config(req);if(!c)return J({error:"Payments are not configured."},503);
        const result=await commercial.beginSandbox(store,a,b);return result.ok?J(payfast.checkout(c,result.order)):J(result,400);
      }
      const result=r==="ai/account/report"?await commercial.respondServiceReport(store,a,b):r==="ai/account/appointment"?await commercial.requestAppointment(store,a,b):r==="ai/account/service"?await commercial.requestService(store,a,b):await commercial.requestCredits(store,a,b);return J(result,result.ok?201:400);
    }

    if (r === "triage" && m === "POST") {
      return await handleTriage(req,{enabled:meter.enabled(),providerKey:process.env.OPENAI_API_KEY,readPolicy:meter.policy,openStore:meter.storeFor,sendProvider:fetch});
    }
    if (r === "tickets" && m === "POST") {
      const b = await body();
      if (b.website) return J({ ok: true });
      if (await limited(req, "new", 10, 3600e3)) return J({ error: "Too many tickets from this connection. Please call or WhatsApp us." }, 429);
      const d = { name: clip(b.name, 100), email: clip(b.email, 120).toLowerCase(), phone: clip(b.phone, 30), company: clip(b.company, 100), location: clip(b.location, 60), category: clip(b.category, 60), priority: SLA[b.priority] ? b.priority : "P3", title: clip(b.title, 140), description: clip(b.description, 3000) };
      if (!d.name || !/^\S+@\S+\.\S+$/.test(d.email) || !d.title || !d.description) return J({ error: "Please complete name, a valid email, a title and a description." }, 400);
      const now = new Date(), iso = now.toISOString(), yr = now.getFullYear();
      const requestId=clip(b.requestId,64);if(!/^[a-f0-9-]{36}$/i.test(requestId))return J({error:"Valid request ID required."},400);
      const id = `CPT-${yr}-${createHmac("sha256",secret()).update(d.email+"\\0"+requestId).digest("hex").slice(0,20).toUpperCase()}`;
      const t = { ...d, id, status: "new", created: iso, updated: iso, slaDue: new Date(now.getTime() + SLA[d.priority] * 60e3).toISOString(), assignee: "", hours: 0, reopenCount: 0, timeline: [{ at: iso, by: "System", public: true, text: "Ticket logged and queued for triage." }] };
      const created=await ticketCreate(T(),t,d,requestId);if(!created.ok)return J({error:created.error},409);
      await reconcileTicket(C(),A(),created.ticket);
      return J({id:created.ticket.id,slaDue:created.ticket.slaDue},created.replay?200:201);
    }
    if (r === "track" && m === "POST") {
      if (await limited(req, "track", 40, 3600e3)) return J({ error: "Too many lookups. Try again later." }, 429);
      const b = await body(), t = await getTicket(b.id);
      if (!t || t.email !== clip(b.email, 120).toLowerCase()) return J({ error: "No ticket found for that ID and email." }, 404);
      return J(pub(t));
    }
    if (r === "respond" && m === "POST") {
      if (await limited(req, "respond", 20, 3600e3)) return J({ error: "Too many requests." }, 429);
      const b=await body(),prev=await T().getWithMetadata(clip(b.id,30).toUpperCase(),{type:"json",consistency:"strong"}),t=prev?.data;
      if (!t || t.email !== clip(b.email, 120).toLowerCase()) return J({ error: "Ticket not found." }, 404);
      if (t.status !== "resolved") return J({ error: "This ticket is not awaiting your confirmation." }, 409);
      const now = new Date().toISOString();
      if (b.action === "reopen") {
        const why = clip(b.reason, 1000); if (!why) return J({ error: "Please tell us what is still wrong." }, 400);
        Object.assign(t, { status: "reopened", reopenCount: (t.reopenCount || 0) + 1, updated: now, resolvedAt: null, slaDue: new Date(Date.now() + SLA.P2 * 60e3).toISOString() });
        t.timeline.push({ at: now, by: t.name, public: true, text: "Client reopened the ticket: " + why }, { at: now, by: "System", public: true, text: "Re-dispatched to the L3 queue (2h target)." });

      } else if (b.action === "confirm") {
        const rating = Math.round(Number(b.rating)); if (!(rating >= 1 && rating <= 5)) return J({ error: "Please choose a rating from 1 to 5." }, 400);
        t.csat = { rating, comment: clip(b.comment, 1000), at: now }; t.status = "closed"; t.updated = now;
        t.timeline.push({ at: now, by: t.name, public: true, text: `Resolution confirmed with a ${rating}/5 satisfaction rating.` });

      } else return J({ error: "Unknown action." }, 400);
      if(!await ticketCommit(T(),t,prev.etag,{who:t.email,action:b.action==="reopen"?"ticket.reopened":"ticket.csat"}))return J({error:"Ticket changed; reload before retrying."},409);await flushTicketAudit(A(),t);return J(pub(t));
    }

    // ---------- ADMIN AUTH ----------
    if (r === "admin/logout") return J({ ok: true }, 200, { "set-cookie": "cpt_s=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0" });

    if (p[0] === "admin") {
      const me = adminOf(req); if (!me) return J({ error: "Not signed in." }, 401);
      if (r === "admin/me") return J({ email: me.email });
      if(r==="admin/ai-usage"&&m==="GET")return J(await meter.report(meter.storeFor(req)));
      if(r==="admin/ai-commercial"&&!String(process.env.AI_COMMERCIAL_ADMIN_EMAILS||"").toLowerCase().split(",").map(x=>x.trim()).filter(Boolean).includes(String(me.email||"").toLowerCase()))return J({error:"Commercial management requires a designated commercial administrator."},403);
      if(r==="admin/ai-commercial"&&m==="GET")return J({enabled:commercial.enabled(),...await commercial.adminView(meter.storeFor(req)),usage:await meter.report(meter.storeFor(req))});
      if(r==="admin/ai-commercial"&&m==="POST"){
        if(!commercial.enabled()||!meter.enabled())return J({error:"Company AI accounts are not enabled yet."},503);
        if(!meter.originOK(req))return J({error:"Invalid origin."},403);
        const b=await body(),store=meter.storeFor(req);b.actor=me.email;
        if(b.action==="linkTicket"){
          if(typeof b.ticketId!=="string"||!/^CPT-[A-Za-z0-9-]+$/.test(b.ticketId)||!await getTicket(b.ticketId))return J({error:"Ticket not found."},404);
          const result=await commercial.linkTicket(store,b);
          if(result.ok)await audit(me.email,b.unlink===true?"crm.unlink":"crm.link",b.ticketId,b.companyId);
          return J(result,result.ok?200:400);
        }
        const actions={company:()=>commercial.createCompany(store,b,meter.plans),companyState:()=>commercial.setCompany(store,b),member:()=>commercial.issueMember(store,b),revoke:()=>commercial.revokeMember(store,b),quote:()=>commercial.quoteOrder(store,b),quoteService:()=>commercial.quoteService(store,b),fulfilService:()=>commercial.fulfilService(store,b),job:()=>commercial.manageJob(store,b),confirm:()=>commercial.confirmOrder(store,b),cancel:()=>commercial.cancelOrder(store,b),cost:()=>commercial.recordCost(store,b)};
        if(!Object.hasOwn(actions,b.action))return J({error:"Unknown action."},400);
        const result=await actions[b.action]();return J(result,result.ok?200:400);
      }

      if(r==="admin/ai-passes"&&m==="POST"){
        if(!meter.enabled())return J({error:"Metering must be enabled before issuing passes."},503);
        if(!meter.originOK(req))return J({error:"Invalid origin."},403);
        const b=await body(),a=await meter.issue(meter.storeFor(req),b.plan);
        return a?J(a,201):J({error:"Unknown access plan."},400);
      }
      if(r==="admin/ai-passes/revoke"&&m==="POST"){
        if(!meter.originOK(req))return J({error:"Invalid origin."},403);
        const b=await body();return await meter.revoke(meter.storeFor(req),String(b.id||""))?J({ok:true}):J({error:"Pass not found or changed. Retry."},404);
      }

      if (r === "admin/tickets" && m === "GET") {
        const { blobs } = await T().list({ prefix: "CPT-" });
        const all = (await Promise.all(blobs.map(b => T().get(b.key, { type: "json" })))).filter(Boolean);
        return J(all.sort((a, b) => b.created.localeCompare(a.created)));
      }
      if (p[1] === "tickets" && p[2] && m === "PATCH") {
        const t = await getTicket(p[2]); if (!t) return J({ error: "Not found." }, 404);
        const b = await body(), now = new Date().toISOString(), ch = [];
        if (b.status && b.status !== t.status) {
          if (!STATUSES.includes(b.status)) return J({ error: "Bad status." }, 400);
          t.timeline.push({ at: now, by: me.email, public: true, text: `Status changed to ${b.status.replace("_", " ")}.` }); ch.push(`status ${t.status}→${b.status}`);
          t.status = b.status; t.resolvedAt = b.status === "resolved" ? now : t.resolvedAt;
        }
        if (SLA[b.priority] && b.priority !== t.priority) { ch.push(`priority ${t.priority}→${b.priority}`); t.priority = b.priority; t.slaDue = new Date(new Date(t.created).getTime() + SLA[b.priority] * 60e3).toISOString(); }
        if (typeof b.assignee === "string" && b.assignee !== t.assignee) { delete t.staffId; t.assignee = clip(b.assignee, 80); ch.push("assignee " + t.assignee); t.timeline.push({ at: now, by: me.email, public: true, text: t.assignee ? `Assigned to ${t.assignee}.` : "Unassigned." }); }
        if (Number(b.addHours) > 0) { t.hours = Math.round((t.hours + Math.min(Number(b.addHours), 24)) * 100) / 100; ch.push(`+${b.addHours}h`); }
        if (clip(b.note, 2000)) { t.timeline.push({ at: now, by: me.email, public: !!b.notePublic, text: clip(b.note, 2000) }); ch.push(b.notePublic ? "public note" : "internal note"); }
        t.updated = now; await T().setJSON(t.id, t);
        if (ch.length) await audit(me.email, "ticket.updated", t.id, ch.join("; "));
        return J(t);
      }
      if (r === "admin/clients") {
        const { blobs } = await C().list();
        return J((await Promise.all(blobs.map(b => C().get(b.key, { type: "json" })))).filter(Boolean).sort((a, b) => b.tickets.length - a.tickets.length));
      }
      if (r === "admin/audit") {
        const { blobs } = await A().list();
        const keys = blobs.map(b => b.key).sort().reverse().slice(0, 200);
        return J(await Promise.all(keys.map(k => A().get(k, { type: "json" }))));
      }
    }
    return J({ error: "Not found." }, 404);
  } catch (e) {
    console.error(e); return J({ error: e.message.includes("SESSION_SECRET") ? e.message : "Server error." }, 500);
  }
};
