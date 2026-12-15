import {h,api} from "/app.js";
const root=document.querySelector("#staff"),call=(path,data)=>api("staff/"+path,data===undefined?"GET":"POST",data);
const field=(label,type="text")=>{const input=h("input",{type,required:true});return {input,node:h("label",{},label,input)}};
const button=(label,fn)=>h("button",{class:"btn",type:"button",onclick:()=>run(fn)},label);
const status=h("p",{role:"status"});
async function run(fn){try{status.textContent="";await fn()}catch(e){status.textContent=e.message}}
function show(...nodes){root.replaceChildren(...nodes,status)}
async function boot(){
 let me;try{me=(await call("me")).account}catch{}
 if(!me){const e=field("Email","email"),p=field("Password","password");show(h("form",{class:"card",onsubmit:ev=>{ev.preventDefault();run(async()=>{await call("login",{email:e.input.value,password:p.input.value});await boot()})}},h("h2",{},"Individual staff sign in"),e.node,p.node,h("button",{class:"btn"},"Sign in")),button("Manage staff using existing administrator session",accounts));return}
 if(me.mustChange){const p=field("New password (14–128 characters)","password");show(h("h2",{},"Replace temporary password"),p.node,button("Save password",async()=>{await call("password",{password:p.input.value});await boot()}));return}
 show(h("h2",{},me.name+" · "+me.role),button("Sign out",async()=>{await call("logout",{});await boot()}),...(me.role==="admin"?[button("Manage staff",accounts)]:[]));
 if(["admin","manager","engineer"].includes(me.role)){root.append(button("Availability and dispatch",()=>dispatch(me)));await tickets(me);await jobs(me)}
 if(["admin","commercial"].includes(me.role))root.append(button("Commercial records",finance));
}
async function accounts(){
 const rows=await call("accounts"),n=field("Name"),e=field("Email","email"),role=h("select",{"aria-label":"Role"},...["admin","manager","engineer","commercial"].map(x=>h("option",{value:x},x)));
 show(h("h2",{},"Staff management"),button("Back",boot),n.node,e.node,role,button("Create account",async()=>{const r=await call("accounts",{action:"create",name:n.input.value,email:e.input.value,role:role.value});await accounts();status.textContent="Temporary password (copy securely now): "+r.temporary}));
 for(const x of rows){const changeRole=h("select",{"aria-label":"New role"},...["admin","manager","engineer","commercial"].map(v=>h("option",{value:v,selected:v===x.role},v)));root.append(h("section",{class:"card"},h("h3",{},x.name+" · "+x.role),h("p",{},x.email+" · "+(x.active?"Active":"Suspended")),button(x.active?"Suspend":"Activate",async()=>{await call("accounts",{action:"state",id:x.id,active:!x.active});await accounts()}),button("Revoke sessions",async()=>{await call("accounts",{action:"revoke",id:x.id});await accounts()}),button("Reset password",async()=>{const r=await call("accounts",{action:"reset",id:x.id});await accounts();status.textContent="Temporary password (copy securely now): "+r.temporary}),changeRole,button("Change role",async()=>{await call("accounts",{action:"role",id:x.id,role:changeRole.value});await accounts()})))}
}
async function jobs(me){
 const rows=await call("jobs"),engineers=me.role==="engineer"?[]:await call("engineers");
 root.append(h("h2",{},me.role==="engineer"?"My jobs":"Service jobs"));
 for(const o of rows){const j=o.job,card=h("section",{class:"card"},h("h3",{},o.company+" · "+o.serviceType),h("p",{},o.summary||""),h("p",{},o.id+" · "+(o.sandbox?"Sandbox rehearsal":"Authorised service")+" · "+(j?.state||"Unassigned")));
 const act=(step,extra={})=>async()=>{await call("jobs",{id:o.id,step,...extra});await boot()};
 if(!j&&me.role!=="engineer"){const select=h("select",{"aria-label":"Engineer"},...engineers.map(x=>h("option",{value:x.id},x.name))),start=field("Appointment (SAST)","datetime-local"),duration=field("Minutes","number");duration.input.value="60";card.append(select,start.node,duration.node,button("Assign",()=>act("assign",{engineerId:select.value,start:start.input.value,duration:Number(duration.input.value)})()))}
 if(j?.staffId){card.append(h("p",{},j.engineer+" · "+new Date(j.start).toLocaleString("en-ZA",{timeZone:"Africa/Johannesburg"})));if(j.state==="scheduled"){if(j.staffId===me.id)card.append(button("Accept",act("accept")));card.append(button("Start",act("start")))}if(j.state==="in progress"){const mins=field("Minutes","number"),note=field("Work note");card.append(mins.node,note.node,button("Record time",()=>act("time",{minutes:Number(mins.input.value),note:note.input.value})()),button("Complete",act("complete")))}for(const entry of j.entries||[])card.append(h("p",{},entry.minutes+" min · "+entry.note))}
 root.append(card)}
}
run(boot);

async function tickets(me){
 const rows=await call("tickets"),engineers=me.role==="engineer"?[]:await call("engineers");
 root.append(h("h2",{},me.role==="engineer"?"My tickets":"Support tickets"));
 for(const t of rows){const card=h("section",{class:"card"},h("h3",{},t.id+" · "+t.title),h("p",{},t.company+" · "+t.status+" · "+(t.assignee||"Unassigned")),h("p",{},t.description||""));
 if(me.role!=="engineer"){const select=h("select",{"aria-label":"Engineer"},...engineers.map(x=>h("option",{value:x.id},x.name)));card.append(select,button("Assign ticket",async()=>{await call("tickets",{id:t.id,action:"assign",engineerId:select.value});await boot()}))}
 if(["new","reopened","in_progress"].includes(t.status)){const note=field("Technical note"),state=h("select",{"aria-label":"Status"},h("option",{value:"in_progress"},"In progress"),h("option",{value:"resolved"},"Resolved"));card.append(note.node,state,button("Update ticket",async()=>{await call("tickets",{id:t.id,action:"update",status:state.value,note:note.input.value});await boot()}))}
 root.append(card)}
}
async function finance(){
 const d=await call("commercial");show(h("h2",{},"Commercial records"),button("Back",boot),h("p",{},"Verified receipts: R "+(d.revenueCents/100).toFixed(2)));
 for(const o of d.orders||[]){const card=h("section",{class:"card"},h("h3",{},o.id+" · "+o.kind),h("p",{},o.state+" · "+(o.summary||"")),h("p",{},"Quoted: R "+((o.amountCents||0)/100).toFixed(2)));
 if(o.state==="requested"&&o.kind==="service"){const amount=field("Agreed amount (ZAR)","number"),scope=field("Agreed scope");card.append(amount.node,scope.node,button("Issue quotation",async()=>{await call("commercial",{action:"quoteService",id:o.id,amountCents:Math.round(Number(amount.input.value)*100),scope:scope.input.value});await finance()}))}
 root.append(card)}
}

async function dispatch(me){
 const profiles=await call("availability"),orders=await call("jobs");
 show(h("h2",{},"Availability and dispatch · SAST"),button("Back",boot));
 const fmt=n=>String(Math.floor(n/60)).padStart(2,"0")+":"+String(n%60).padStart(2,"0"),local=n=>new Date(n+7200000).toISOString().slice(0,16);
 for(const e of profiles){const p=e.profile,card=h("section",{class:"card"},h("h3",{},e.name),h("p",{},p?"Availability configured":"Not configured — bookings blocked"));
 const days=Array.from({length:7},(_,i)=>{const f=field(["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"][i]+" (HH:MM-HH:MM, comma separated; blank = off)");f.input.required=false;f.input.value=(p?.days[i]||[]).map(x=>x.map(fmt).join("-")).join(",");card.append(f.node);return f.input});
 const blocks=field("Unavailable periods (start/end, comma separated; YYYY-MM-DDTHH:MM)");blocks.input.value=(p?.blocks||[]).map(x=>local(x.start)+"/"+local(x.end)).join(",");const travel=field("Onsite travel buffer each side (minutes)","number");travel.input.value=p?.travel??0;const skills=field("Skills (comma separated)");skills.input.value=(p?.skills||[]).join(",");card.append(blocks.node,travel.node,skills.node);
 if(me.role==="engineer"){for(const x of [...days,blocks.input,travel.input,skills.input])x.disabled=true}else card.append(button("Save availability",async()=>{await call("availability",{id:e.id,days:days.map(x=>x.value.trim()?x.value.split(",").map(y=>y.trim().split("-")):[]),blocks:blocks.input.value.trim()?blocks.input.value.split(",").map(x=>{const [start,end]=x.trim().split("/");return {start,end}}):[],travel:Number(travel.input.value),skills:skills.input.value.split(",")});await dispatch(me)}));root.append(card)}
 root.append(h("h2",{},"Dispatch agenda"));
 for(const o of orders.filter(x=>x.job).sort((a,b)=>a.job.start.localeCompare(b.job.start)))root.append(h("p",{},local(Date.parse(o.job.start))+" · "+o.job.engineer+" · "+o.company+" · "+o.job.state));
 if(me.role!=="engineer")for(const o of orders.filter(x=>!x.job)){const start=field("Requested start (SAST)","datetime-local"),duration=field("Duration (minutes)","number"),out=h("div");duration.input.value="60";root.append(h("section",{class:"card"},h("h3",{},o.company+" · "+o.serviceType),start.node,duration.node,button("Find available engineers",async()=>{const b={id:o.id,start:start.input.value,duration:Number(duration.input.value)},rows=await call("recommend",b);out.replaceChildren(...(rows.length?rows.map(e=>h("p",{},e.name+" · "+e.bookedMinutes+" booked minutes",button("Assign",async()=>{await call("jobs",{...b,step:"assign",engineerId:e.id});await dispatch(me)}))):[h("p",{},"No available engineer")]))}),out))}
}
