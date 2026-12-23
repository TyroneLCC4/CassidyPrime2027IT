import {h,api} from "/app.js";
const root=document.querySelector("#staff"),call=(path,data)=>api("staff/"+path,data===undefined?"GET":"POST",data);
const field=(label,type="text")=>{const input=h("input",{type,required:true});return {input,node:h("label",{},label,input)}};
const button=(label,fn)=>h("button",{class:"btn",type:"button",onclick:()=>run(fn)},label);
const status=h("p",{role:"status"});
async function run(fn){try{status.textContent="";await fn()}catch(e){status.textContent=e.message}}
let session=null;
function show(...nodes){
 const nav=document.querySelector("#workspace-nav");nav.replaceChildren();
 if(session&&!session.mustChange){
 const me=session,ops=["admin","manager","engineer"].includes(me.role),commercial=["admin","commercial"].includes(me.role);
 const open=(label,fn)=>nav.append(button(label,fn));
 open("Overview",()=>overview(me));
 if(ops){open("Support tickets",async()=>{show();await tickets(me)});open("Service jobs",async()=>{show();await jobs(me)});open("Availability & dispatch",()=>dispatch(me))}
 if(commercial)open("Commercial & finance",finance);
 if(me.role==="admin"){open("Staff accounts",accounts);open("CRM and audit",adminRecords);open("Staff recovery",staffRecovery);open("AI usage and passes",aiAdministration)}
 open("Replace authenticator",()=>{const p=field("Current password","password"),c=field("Fresh authenticator or unused recovery code");show(h("h2",{},"Replace authenticator"),p.node,c.node,button("Start replacement",async()=>{const r=await call("mfa/replace/begin",{password:p.input.value,code:c.input.value});p.input.value="";c.input.value="";const n=field("New authenticator code");show(h("h2",{},"Confirm new authenticator"),h("p",{},"Add this key to your authenticator. Existing authenticator remains active until confirmation."),h("p",{},r.secret),n.node,button("Confirm replacement",async()=>{await call("mfa/replace/confirm",{code:n.input.value});session=null;await boot()}),button("Cancel",()=>overview(me)))}))});
 open("Recovery codes",()=>{const p=field("Current password","password"),c=field("Fresh authenticator code");show(h("h2",{},"Recovery codes"),h("p",{},"Generating new codes invalidates all previous codes. Store them offline. Each code can be used once with your password."),p.node,c.node,button("Generate recovery codes",async()=>{const r=await call("mfa/recovery",{password:p.input.value,code:c.input.value});show(h("h2",{},"Save these recovery codes now"),h("p",{},"These codes will not be displayed again."),...r.codes.map(x=>h("p",{},x)),button("Done",()=>overview(me))) }))});
 open("Sign out",async()=>{await call("logout",{});session=null;await boot()});
 }
 root.replaceChildren(h("div",{class:"workspace-identity"},session?session.name+" · "+session.role:"Secure staff access"),status,...nodes);
}
async function overview(me){
 show(h("h1",{},"Management overview"),h("p",{},"Select a workspace to manage your assigned responsibilities."));
 const tiles=h("div",{class:"workspace-tiles"});root.append(tiles);
 const tile=(label,value,detail,fn)=>tiles.append(h("section",{class:"card"},h("h3",{},label),h("strong",{class:"workspace-metric"},String(value)),h("p",{},detail),button("Open "+label,fn)));
 if(["admin","manager","engineer"].includes(me.role)){
 const [t,o]=await Promise.all([call("tickets"),call("jobs")]);
 tile("Support tickets",t.length,"Visible to your role",async()=>{show();await tickets(me)});
 tile("Service jobs",o.length,"Eligible service orders",async()=>{show();await jobs(me)});
 tile("Active appointments",o.filter(x=>["scheduled","in progress"].includes(x.job?.state)).length,"Scheduled or in progress",()=>dispatch(me));
 }
 if(["admin","commercial"].includes(me.role)){
 const d=await call("commercial");
 tile("Commercial records",d.orders.length,"Quotes and orders",finance);
 tile("Sandbox payments","R "+(d.finance.sandboxPaidCents/100).toFixed(2),"Test payments only",finance);
 const contribution=d.sandboxCostReport?.recordedContributionCents;
 tile("Recorded contribution",Number.isFinite(contribution)?"R "+(contribution/100).toFixed(2):"Not recorded","Synthetic costs; may be incomplete",finance);
 if(me.role==="admin")tile("Payment review",(d.paymentReview||[]).length,"Pending provider verification or statement reconciliation",finance);
 }
}

async function boot(){
 let me;try{me=(await call("me")).account;if(!me)throw Error("Invalid session response");}catch(e){session=null;if(e.status!==401){show(h("section",{class:"card"},h("h1",{},"Staff workspace unavailable"),h("p",{role:"status"},e.status===503?"This candidate is not activated. Staff sign-in and operational actions are unavailable.":"Secure staff access could not be verified. No sign-in is available until the service responds."),button("Retry connection",boot),h("a",{href:"/"},"Return to Cassidy Prime IT")));return}}
 if(!me){session=null;const e=field("Email","email"),p=field("Password","password"),code=field("Authenticator or recovery code (if enrolled)");code.input.required=false;show(h("form",{class:"card",onsubmit:ev=>{ev.preventDefault();run(async()=>{await call("login",{email:e.input.value,password:p.input.value,code:code.input.value});await boot()})}},h("h2",{},"Individual staff sign in"),e.node,p.node,code.node,h("button",{class:"btn"},"Sign in")));return}
 if(me.mustChange){session=null;const p=field("New password (14–128 characters)","password");show(h("h2",{},"Replace temporary password"),p.node,button("Save password",async()=>{await call("password",{password:p.input.value});await boot()}));return}
 if(!me.mfaEnabled){session=null;show(h("h2",{},"Set up authenticator MFA"),h("p",{},"Add a time-based account in your authenticator app. Keep the setup key private."),button("Generate setup key",async()=>{const r=await call("mfa/enroll",{}),code=field("Six-digit authenticator code");show(h("h2",{},"Authenticator setup"),h("p",{},"Manual setup key: "+r.secret),h("p",{},"Use time-based codes, six digits, 30 seconds."),code.node,button("Confirm enrollment",async()=>{await call("mfa/confirm",{code:code.input.value});await boot()}))}),button("Sign out",async()=>{await call("logout",{});await boot()}));return}
 session=me;await overview(me);

}
async function accounts(){
 const rows=await call("accounts"),n=field("Name"),e=field("Email","email"),role=h("select",{"aria-label":"Role"},...["admin","manager","engineer","commercial"].map(x=>h("option",{value:x},x)));
 show(h("h2",{},"Staff management"),button("Back",boot),n.node,e.node,role,button("Create account",async()=>{const r=await call("accounts",{action:"create",name:n.input.value,email:e.input.value,role:role.value});await accounts();status.textContent="Temporary password (copy securely now): "+r.temporary}));
 for(const x of rows){const changeRole=h("select",{"aria-label":"New role"},...["admin","manager","engineer","commercial"].map(v=>h("option",{value:v,selected:v===x.role},v)));root.append(h("section",{class:"card"},h("h3",{},x.name+" · "+x.role),h("p",{},x.email+" · "+(x.active?"Active":"Suspended")),button(x.active?"Suspend":"Activate",async()=>{await call("accounts",{action:"state",id:x.id,active:!x.active});await accounts()}),button("Revoke sessions",async()=>{await call("accounts",{action:"revoke",id:x.id});await accounts()}),button("Reset password",async()=>{const r=await call("accounts",{action:"reset",id:x.id});await accounts();status.textContent="Temporary password (copy securely now): "+r.temporary}),changeRole,button("Change role",async()=>{await call("accounts",{action:"role",id:x.id,role:changeRole.value});await accounts()})))}
}
async function jobs(me){
 const rows=await call("jobs"),engineers=me.role==="engineer"?[]:await call("engineers");
 root.append(h("h2",{},me.role==="engineer"?"My jobs":"Service jobs"));if(!rows.length)root.append(h("p",{},me.role==="engineer"?"No service jobs assigned to you. Support tickets are listed separately.":"No eligible service orders."));
 for(const o of rows){const j=o.job,card=h("section",{class:"card"},h("h3",{},o.company+" · "+o.serviceType),h("p",{},o.summary||""),h("p",{},o.id+" · "+(o.sandbox?"Sandbox rehearsal":"Authorised service")+" · "+(j?.state||"Unassigned")));
 const act=(step,extra={})=>async()=>{await call("jobs",{id:o.id,step,...extra});await boot()};
 if(!j&&me.role!=="engineer"){const select=h("select",{"aria-label":"Engineer"},...engineers.map(x=>h("option",{value:x.id},x.name))),start=field("Appointment (SAST)","datetime-local"),duration=field("Minutes","number");duration.input.value="60";card.append(select,start.node,duration.node,button("Assign",()=>act("assign",{engineerId:select.value,start:start.input.value,duration:Number(duration.input.value)})()))}
 if(j&&!j.staffId&&j.state==="completed"&&me.role!=="engineer"){const select=h("select",{"aria-label":"Registered engineer"},...engineers.map(x=>h("option",{value:x.id},x.name))),reason=field("Reason for linking historical job");card.append(h("p",{},"Legacy assignment: "+j.engineer+" — verify who performed the work before linking."),select,reason.node,button("Link completed legacy job",()=>act("linkLegacy",{engineerId:select.value,reason:reason.input.value})()))}
 if(j?.staffId){card.append(h("p",{},j.engineer+" · "+new Date(j.start).toLocaleString("en-ZA",{timeZone:"Africa/Johannesburg"})));if(j.state==="scheduled"){if(j.staffId===me.id)card.append(button("Accept",act("accept")));card.append(button("Start",act("start")))}if(j.state==="in progress"){const mins=field("Minutes","number"),note=field("Work note");card.append(mins.node,note.node,button("Record time",()=>act("time",{minutes:Number(mins.input.value),note:note.input.value})()),button("Complete",act("complete")))}if(j.state==="completed"){if(j.report)card.append(h("p",{},"Service report: "+j.report.summary+" · "+j.report.outcome+" · "+(j.report.response?.decision||"Awaiting customer response")));else{const summary={input:h("textarea",{rows:4,maxlength:2000,required:true,"aria-label":"Customer-visible service summary"})};summary.node=h("label",{},"Customer-visible service summary",summary.input);const outcome=h("select",{"aria-label":"Outcome"},h("option",{value:"resolved"},"Resolved"),h("option",{value:"follow-up required"},"Follow-up required"));card.append(summary.node,outcome,button("Issue service report",()=>act("report",{summary:summary.input.value,outcome:outcome.value})()))}}for(const entry of j.entries||[])card.append(h("p",{},entry.minutes+" min · "+entry.note))}
 root.append(card)}
}
run(boot);

async function tickets(me){
 const rows=await call("tickets"),engineers=me.role==="engineer"?[]:await call("engineers");
 root.append(h("h2",{},me.role==="engineer"?"My tickets":"Support tickets"));
 for(const t of rows){const card=h("section",{class:"card"},h("h3",{},t.id+" · "+t.title),h("p",{},t.company+" · "+t.status+" · "+(t.assignee||"Unassigned")),h("p",{},t.description||""));
 if(me.role!=="engineer"){const scope=field("Customer-visible service scope"),type=h("select",{"aria-label":"Service type"},...["remote","onsite","project"].map(x=>h("option",{value:x},x)));card.append(scope.node,type,button("Create linked service request",async()=>{const r=await call("tickets",{id:t.id,action:"service",summary:scope.input.value,serviceType:type.value});status.textContent="Service request created: "+r.order.id+" — awaiting quotation."}))}
 if(me.role!=="engineer"){const select=h("select",{"aria-label":"Engineer"},...engineers.map(x=>h("option",{value:x.id},x.name)));card.append(select,button("Assign ticket",async()=>{await call("tickets",{id:t.id,action:"assign",engineerId:select.value});await boot()}))}
 if(["new","reopened","in_progress"].includes(t.status)){const n=field("Additional note"),hours=field("Additional billable hours","number"),pub=h("input",{type:"checkbox"}),priority=h("select",{"aria-label":"Priority"},...["","P1","P2","P3","P4"].map(x=>h("option",{value:x},x||"Keep current priority")));card.append(h("p",{},"Recorded hours: "+(t.hours||0)),n.node,h("label",{},pub,"Customer-visible note"),hours.node,...(me.role==="engineer"?[]:[priority]),button("Save ticket details",async()=>{await call("tickets",{id:t.id,action:"details",note:n.input.value,notePublic:pub.checked,hours:Number(hours.input.value||0),...(me.role!=="engineer"&&priority.value?{priority:priority.value}:{})});await boot()}))}
 if(["new","reopened","in_progress"].includes(t.status)){const note=field("Technical note"),state=h("select",{"aria-label":"Status"},h("option",{value:"in_progress"},"In progress"),h("option",{value:"resolved"},"Resolved"));card.append(note.node,state,button("Update ticket",async()=>{await call("tickets",{id:t.id,action:"update",status:state.value,note:note.input.value});await boot()}))}
 root.append(card)}
}
async function finance(){
 const d=await call("commercial");show(h("h2",{},"Commercial records"),button("Back",boot),h("p",{},"Verified receipts · "+d.period+" (UTC): R "+(d.revenueCents/100).toFixed(2)));
 root.append(h("p",{},"Sandbox payments (not revenue): R "+((d.orders||[]).filter(o=>o.state==="sandbox_paid").reduce((n,o)=>n+(o.amountCents||0),0)/100).toFixed(2)),h("p",{},"Sandbox statements only — not tax invoices."));

 const companyName=field("Company name"),plan=h("select",{"aria-label":"Company plan"},...["payg","standalone","essential","professional","managed"].map(x=>h("option",{value:x},x)));
 root.append(h("section",{class:"card"},h("h3",{},"Company accounts"),companyName.node,plan,button("Create company",async()=>{await call("commercial",{action:"company",name:companyName.input.value,plan:plan.value});await finance()})));
 for(const c of d.companies||[]){const label=field("Member label"),role=h("select",{"aria-label":"Member role"},...["support","billing"].map(x=>h("option",{value:x},x))),out=h("p",{role:"status"}),card=h("section",{class:"card"},h("h3",{},c.name),h("p",{},c.id+" · "+c.plan+" · "+(c.suspended?"Suspended":"Active")),button(c.suspended?"Reactivate":"Suspend",async()=>{await call("commercial",{action:"companyState",id:c.id,suspended:!c.suspended});await finance()}),label.node,role,button("Issue member credential",async()=>{const r=await call("commercial",{action:"member",companyId:c.id,label:label.input.value,role:role.value});out.textContent="Deliver securely once: "+r.token+" · expires "+r.expires}),out);
 for(const m of (d.members||[]).filter(x=>x.companyId===c.id))card.append(h("p",{},m.label+" · "+m.role+" · "+(m.revoked?"Revoked":m.expires)),m.revoked?null:button("Revoke "+m.label,async()=>{await call("commercial",{action:"revoke",id:m.id});await finance()}));root.append(card)}
 const period=field("Verified cost month (YYYY-MM)"),costAmount=field("Verified AI cost (ZAR)","number"),costRef=field("Reconciliation reference"),verified=h("input",{type:"checkbox"});period.input.value=d.period;
 root.append(h("section",{class:"card"},h("h3",{},"Verified monthly AI cost"),h("p",{},d.verifiedCostCents===null?"Not recorded":"R "+(d.verifiedCostCents/100).toFixed(2)),period.node,costAmount.node,costRef.node,h("label",{},verified," Independently verified"),button("Record verified cost",async()=>{if(!verified.checked||!costAmount.input.value.trim())throw Error("Verification and amount required.");await call("commercial",{action:"cost",period:period.input.value,amountCents:Math.round(Number(costAmount.input.value)*100),reference:costRef.input.value,verified:true});await finance()})));
 const tid=field("Ticket ID"),cid=field("Company ID");root.append(h("section",{class:"card"},h("h3",{},"Company ticket links"),tid.node,cid.node,button("Link ticket",async()=>{await call("commercial",{action:"linkTicket",ticketId:tid.input.value,companyId:cid.input.value});await finance()}),button("Unlink ticket",async()=>{await call("commercial",{action:"linkTicket",ticketId:tid.input.value,companyId:cid.input.value,unlink:true});await finance()})));
 const money=n=>Number.isFinite(n)?"R "+(n/100).toFixed(2):"Not recorded";
 if(session?.role==="admin"){
 const queue=h("section",{class:"card"},h("h3",{},"Live payment review"),h("p",{},d.livePaymentsEnabled===true&&d.commercialPublicationEnabled===true?"Reconcile verified provider payments against an independent statement.":"Live reconciliation is locked. No real payment action is available."));
 for(const p of d.paymentReview||[]){
 const card=h("section",{class:"card"},h("h4",{},p.id+" · "+p.state),h("p",{},money(p.amountCents)+" · "+(Number.isFinite(p.ageHours)?p.ageHours+" hours old":"Age unavailable")));
 if(p.state==="live_pending")card.append(h("p",{},"Verify the payment with the provider before retrying. Do not mark it paid manually."));
 if(p.state==="live_paid"){
 const order=d.orders.find(o=>o.id===p.id);
 if(order?.kind==="service"&&order.serviceQuote?.accepted!==true)card.append(h("p",{},"Quotation acceptance requires review; retain the payment evidence and do not release the service."));
 else if(d.livePaymentsEnabled===true&&d.commercialPublicationEnabled===true){
 const ref=field("Provider payment reference"),amount=field("Independent statement amount (ZAR)","number"),statement=field("Independent statement reference"),verified=h("input",{type:"checkbox"});amount.input.min="0";amount.input.step="0.01";
 card.append(h("p",{},"Expected provider reference: "+(p.liveReference||"Unavailable")),ref.node,amount.node,statement.node,h("label",{},verified," I independently verified the provider payment and statement."),button("Reconcile payment",async()=>{const cents=Math.round(Number(amount.input.value)*100);if(!verified.checked||!amount.input.value.trim()||!Number.isSafeInteger(cents)||cents!==p.amountCents||ref.input.value.trim()!==p.liveReference||!statement.input.value.trim())throw Error("Independent reference and amount must match the payment record.");await call("commercial",{action:"reconcileLive",id:p.id,reference:ref.input.value.trim(),amountCents:cents,statementReference:statement.input.value.trim(),verified:true});await finance()}));
 }
 }
 queue.append(card);
 }
 if(!(d.paymentReview||[]).length)queue.append(h("p",{},"No payment records awaiting review."));root.append(queue);
 }
 if(d.finance){const f=d.finance;root.append(h("section",{class:"card"},h("h3",{},"Financial overview · all orders"),h("p",{},"Open quotations (not receivables): "+money(f.quotedCents)),h("p",{},"Sandbox payments: "+money(f.sandboxPaidCents)),h("p",{},"Sandbox statements: "+money(f.sandboxStatementCents)),h("p",{},"Pending requests: "+f.pendingRequests),h("p",{},"Recorded service minutes: "+f.recordedMinutes)))}
 if(d.sandboxCostReport){const r=d.sandboxCostReport,ref=field("Unique synthetic cost reference"),note=field("Overhead description"),amount=field("Overhead amount (R)","number");root.append(h("section",{class:"card"},h("h3",{},"Sandbox cost accounting · all time"),h("p",{},"Recorded job contribution (incomplete costs possible): "+money(r.recordedContributionCents)),h("p",{},"Jobs without labour cost: "+r.uncostedJobs),h("p",{},"Recorded overhead: "+money(r.overheadCents)),ref.node,note.node,amount.node,button("Record synthetic overhead",async()=>{if(!amount.input.value.trim())throw Error("Enter amount.");await call("commercial",{action:"sandboxCost",kind:"overhead",reference:ref.input.value,note:note.input.value,amountCents:Math.round(Number(amount.input.value)*100)});await finance()}),...r.entries.map(e=>h("p",{},e.reference+" · "+e.kind+" · "+money(e.amountCents)+" · "+e.note))))}
 for(const o of d.orders||[]){const card=h("section",{class:"card"},h("h3",{},o.id+" · "+o.kind),h("p",{},o.state+" · "+(o.summary||"")),h("p",{},"Quoted: R "+((o.amountCents||0)/100).toFixed(2)));
 if(Number.isInteger(o.estimate?.amountCents)){card.append(h("p",{},"Estimated labour: R "+(o.estimate.amountCents/100).toFixed(2)));if(Number.isInteger(o.amountCents))card.append(h("p",{},"Quote difference: R "+((o.amountCents-o.estimate.amountCents)/100).toFixed(2)+" · "+(o.varianceReason||(o.amountCents===o.estimate.amountCents?"No difference":"Historical quote — explanation not recorded"))))}
 if(o.job)card.append(h("p",{},"Recorded work: "+(o.job.entries||[]).reduce((n,e)=>n+(e.minutes||0),0)+" minutes"));
 const cost=d.sandboxCostReport?.jobs.find(x=>x.id===o.id);
 if(cost){const kind=h("select",{"aria-label":"Cost category"},...["labour","travel","parking","materials","subcontractor","other"].map(x=>h("option",{value:x},x))),amount=field("Hourly internal cost for labour, otherwise total expense (R)","number"),ref=field("Unique synthetic cost reference"),note=field("Cost explanation");card.append(h("p",{},"Internal labour: "+(cost.labourCents===null?"Not recorded":money(cost.labourCents))),h("p",{},"Recorded direct expenses: "+money(cost.directCents)),h("p",{},"Recorded contribution: "+(cost.contributionCents===null?"Incomplete":money(cost.contributionCents))),kind,amount.node,ref.node,note.node,button("Record synthetic job cost",async()=>{if(!amount.input.value.trim())throw Error("Enter amount.");await call("commercial",{action:"sandboxCost",id:o.id,kind:kind.value,amountCents:Math.round(Number(amount.input.value)*100),reference:ref.input.value,note:note.input.value});await finance()}))}
 if(o.sourceTicketId)card.append(h("p",{},"Source ticket: "+o.sourceTicketId));
 if(o.sandboxStatement)card.append(h("p",{},"TEST statement "+o.sandboxStatement.id+" · R "+(o.sandboxStatement.amountCents/100).toFixed(2)+" · NOT A TAX INVOICE"));
 else if(o.kind==="service"&&o.state==="sandbox_paid"&&o.job?.report?.response?.decision==="accepted")card.append(button("Issue sandbox statement",async()=>{await call("commercial",{action:"statement",id:o.id});await finance()}));
 if(o.state==="requested"&&o.kind==="service"){const amount=field("Agreed amount (ZAR)","number"),scope=field("Agreed scope"),reason=field("Reason for estimate difference (if applicable)");if(Number.isInteger(o.estimate?.amountCents))amount.input.value=(o.estimate.amountCents/100).toFixed(2);card.append(amount.node,scope.node,reason.node,button("Issue quotation",async()=>{await call("commercial",{action:"quoteService",id:o.id,amountCents:Math.round(Number(amount.input.value)*100),scope:scope.input.value,varianceReason:reason.input.value});await finance()}))}
 if(o.state==="requested"&&o.kind!=="service"){const credits=field("Quoted credits","number"),amount=field("Quote amount (ZAR)","number");card.append(credits.node,amount.node,button("Quote AI credits",async()=>{await call("commercial",{action:"quote",id:o.id,credits:Number(credits.input.value),amountCents:Math.round(Number(amount.input.value)*100)});await finance()}))}
 if(o.kind==="service"&&o.state==="quoted")card.append(h("p",{},o.serviceQuote?.accepted?"Customer quotation acceptance recorded.":"Awaiting valid customer quotation acceptance."));
 if(o.state==="quoted"&&d.commercialPublicationEnabled!==true)card.append(h("p",{},"Payment confirmation is locked pending commercial publication approval."));
 if(d.commercialPublicationEnabled===true&&o.state==="quoted"&&(o.kind!=="service"||o.serviceQuote?.accepted===true)){const ref=field("External payment reference"),verified=h("input",{type:"checkbox"}),amount=field("Independently verified payment amount (ZAR)","number");amount.input.min="0";amount.input.step="0.01";card.append(ref.node,...(o.kind==="service"?[amount.node]:[]),h("label",{},verified," Payment independently verified"),button("Confirm verified payment",async()=>{if(!verified.checked)throw Error("Independent payment verification required.");const cents=Math.round(Number(amount.input.value)*100);if(o.kind==="service"&&(!amount.input.value.trim()||!Number.isSafeInteger(cents)||cents!==o.amountCents))throw Error("Verified amount must match the accepted quotation.");await call("commercial",{action:"confirm",id:o.id,reference:ref.input.value,verified:true,...(o.kind==="service"?{amountCents:cents}:{})});await finance()}))}
 if(["requested","quoted"].includes(o.state))card.append(button("Cancel pending request",async()=>{await call("commercial",{action:"cancel",id:o.id});await finance()}));
 root.append(card)}
}

async function dispatch(me){
 const profiles=await call("availability"),orders=await call("jobs");
 show(h("h2",{},"Availability and dispatch · SAST"),button("Back",boot));
 const fmt=n=>String(Math.floor(n/60)).padStart(2,"0")+":"+String(n%60).padStart(2,"0"),local=n=>new Date(n+7200000).toISOString().slice(0,16);
 for(const e of profiles){const p=e.profile,card=h("section",{class:"card"},h("h3",{},e.name),h("p",{},p?"Availability configured":"Not configured — bookings blocked"));
 const days=Array.from({length:7},(_,i)=>{
 const day=h("fieldset",{},h("legend",{},["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"][i]));
 const slots=[],existing=p?.days[i]||[],enabled=h("input",{type:"checkbox"});enabled.checked=existing.length>0;
 day.append(h("label",{},enabled," Working day"));
 const add=(pair)=>{const from=field("From","time"),to=field("To","time"),line=h("div",{},from.node,to.node);from.input.value=pair?fmt(pair[0]):"08:00";to.input.value=pair?fmt(pair[1]):"17:00";const slot={from:from.input,to:to.input,line};slots.push(slot);if(me.role!=="engineer")line.append(button("Remove period",()=>{slots.splice(slots.indexOf(slot),1);line.remove()}));else{from.input.disabled=true;to.input.disabled=true}day.append(line)};
 for(const pair of existing)add(pair);if(!existing.length&&me.role!=="engineer")add(null);
 if(me.role!=="engineer")day.append(button("Add working period",()=>{if(slots.length<4)add(null)}));else enabled.disabled=true;
 card.append(day);return {enabled,slots};
 });
 const blocks=field("Unavailable periods (start/end, comma separated; YYYY-MM-DDTHH:MM)");blocks.input.value=(p?.blocks||[]).map(x=>local(x.start)+"/"+local(x.end)).join(",");const travel=field("Onsite travel buffer each side (minutes)","number");travel.input.value=p?.travel??0;const skills=field("Skills (comma separated)");skills.input.value=(p?.skills||[]).join(",");card.append(blocks.node,travel.node,skills.node);
 if(me.role==="engineer"){for(const x of [blocks.input,travel.input,skills.input])x.disabled=true}else card.append(button("Save availability",async()=>{await call("availability",{id:e.id,days:days.map(x=>x.enabled.checked?x.slots.map(y=>[y.from.value,y.to.value]):[]),blocks:blocks.input.value.trim()?blocks.input.value.split(",").map(x=>{const [start,end]=x.trim().split("/");return {start,end}}):[],travel:Number(travel.input.value),skills:skills.input.value.split(",")});await dispatch(me)}));root.append(card)}
 const calendar=h("section",{class:"card"}),weekLabel=h("h3"),grid=h("div");let offset=0;
 function drawWeek(){const now=new Date(Date.now()+7200000),monday=Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate()-((now.getUTCDay()+6)%7)+offset*7);weekLabel.textContent="Week of "+new Date(monday).toISOString().slice(0,10);grid.replaceChildren();
 for(let i=0;i<7;i++){const date=new Date(monday+i*86400000).toISOString().slice(0,10),day=h("section",{class:"card"},h("h4",{},["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"][i]+" · "+date));
 const bookings=orders.filter(o=>o.job&&local(Date.parse(o.job.start)).slice(0,10)===date).sort((a,b)=>a.job.start.localeCompare(b.job.start));
 for(const e of profiles){const slots=e.profile?.days[(i+1)%7]||[];day.append(h("p",{},e.name+": "+(slots.map(x=>x.map(fmt).join("–")).join(", ")||"No configured hours")));for(const block of e.profile?.blocks||[]){if(local(block.start).slice(0,10)<=date&&local(block.end).slice(0,10)>=date)day.append(h("p",{},"Unavailable: "+local(block.start)+" – "+local(block.end)))}}
 for(const o of bookings)day.append(h("p",{},local(Date.parse(o.job.start)).slice(11)+"–"+local(Date.parse(o.job.end)).slice(11)+" · "+o.job.engineer+" · "+o.company+" · "+o.job.state));if(!bookings.length)day.append(h("p",{},"No bookings"));grid.append(day)}}
 calendar.append(weekLabel,button("Previous week",()=>{offset--;drawWeek()}),button("This week",()=>{offset=0;drawWeek()}),button("Next week",()=>{offset++;drawWeek()}),grid);root.append(calendar);drawWeek();
 root.append(h("h2",{},"Dispatch agenda"));
 if(me.role!=="engineer")for(const o of orders.filter(x=>x.job?.staffId&&x.job.state==="scheduled")){
 const select=h("select",{"aria-label":"Engineer"},...profiles.map(e=>h("option",{value:e.id},e.name)));select.value=o.job.staffId;
 const start=field("New appointment (SAST)","datetime-local"),duration=field("Duration (minutes)","number"),reason=field("Reason for change");start.input.value=local(Date.parse(o.job.start));duration.input.value=String((Date.parse(o.job.end)-Date.parse(o.job.start))/60000);
 root.append(h("section",{class:"card"},h("h3",{},"Reschedule · "+o.company),select,start.node,duration.node,reason.node,button("Confirm change",async()=>{await call("jobs",{id:o.id,step:"reschedule",engineerId:select.value,start:start.input.value,duration:Number(duration.input.value),reason:reason.input.value});await dispatch(me)})));
 }

 for(const o of orders.filter(x=>x.job).sort((a,b)=>a.job.start.localeCompare(b.job.start)))root.append(h("p",{},local(Date.parse(o.job.start))+" · "+o.job.engineer+" · "+o.company+" · "+o.job.state));
 if(me.role!=="engineer")for(const o of orders.filter(x=>!x.job)){const start=field("Requested start (SAST)","datetime-local"),duration=field("Duration (minutes)","number"),out=h("div");duration.input.value="60";root.append(h("section",{class:"card"},h("h3",{},o.company+" · "+o.serviceType),start.node,duration.node,button("Find available engineers",async()=>{const b={id:o.id,start:start.input.value,duration:Number(duration.input.value)},rows=await call("recommend",b);out.replaceChildren(...(rows.length?rows.map(e=>h("p",{},e.name+" · "+e.bookedMinutes+" booked minutes",button("Assign",async()=>{await call("jobs",{...b,step:"assign",engineerId:e.id});await dispatch(me)}))):[h("p",{},"No available engineer")]))}),out))}
}

async function adminRecords(){
 show(h("h2",{},"CRM and audit"));const [clients,audit]=await Promise.all([call("clients"),call("audit")]);const id=field("Ticket ID to reconcile");
 root.append(id.node,button("Reconcile ticket",async()=>{await call("ticket-reconcile",{id:id.input.value});await adminRecords()}),h("h3",{},"Customer records"),...clients.map(c=>h("section",{class:"card"},h("strong",{},c.name||c.email),h("p",{},c.email),h("p",{},(c.tickets||[]).join(", ")))),h("h3",{},"Recent audit events"),...audit.map(e=>h("p",{},[e.at,e.who,e.action,e.target].join(" · "))));
}

async function staffRecovery(){
 const id=field("Affected staff ID"),reason=field("Verified identity and recovery reason"),p=field("Your current password","password"),c=field("Your fresh authenticator code");
 show(h("h2",{},"Dual administrator recovery"),h("p",{},"Verify identity independently before approval. Two different administrators other than the affected account must approve within 15 minutes."),id.node,reason.node,p.node,c.node,button("Approve recovery",async()=>{const r=await call("recovery/approve",{id:id.input.value,reason:reason.input.value,password:p.input.value,code:c.input.value});p.input.value="";c.input.value="";show(h("h2",{},r.pending?"Awaiting independent second approval":"Recovery authorized"),r.pending?h("p",{},"Second administrator must sign in separately."):h("p",{},"Temporary credential issued. Secure delivery is required; never send through ordinary email."),r.pending?null:h("p",{},r.temporary),button("Done",()=>overview(session))) }));
}

async function aiAdministration(){
 const d=await call("ai-usage"),id=field("Pass ID"),plan=field("Approved plan identifier");
 show(h("h2",{},"AI usage and passes"),h("pre",{},JSON.stringify(d,null,2)),id.node,button("Revoke pass",async()=>{await call("ai-passes",{action:"revoke",id:id.input.value});await aiAdministration()}),plan.node,button("Issue pass",async()=>{const r=await call("ai-passes",{action:"issue",plan:plan.input.value});show(h("h2",{},"Pass issued"),h("p",{},"Deliver securely; do not log or email access credentials."),h("pre",{},JSON.stringify(r,null,2)),button("Done",aiAdministration))}));
}
