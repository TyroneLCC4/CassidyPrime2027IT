import {chromium,firefox,webkit} from "playwright";
import assert from "node:assert/strict";
import {estimateSupport} from "../netlify/lib/pricing.mjs";
import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {createRequire} from "node:module";
const require=createRequire(import.meta.url),axePath=require.resolve("axe-core/axe.min.js");
const auditFailures=[];
import {resolve,extname,relative,isAbsolute,sep} from "node:path";
const root=resolve("public"),server=createServer(async(req,res)=>{
 try{const path=resolve(root,"."+new URL(req.url,"http://localhost").pathname.replace(/^\/$/,"/index.html"));
 const rel=relative(root,path);if(!rel||rel===".."||rel.startsWith(".."+sep)||isAbsolute(rel)){res.writeHead(403).end();return}
 const types={".html":"text/html",".js":"text/javascript",".css":"text/css",".png":"image/png",".svg":"image/svg+xml"};
 res.setHeader("Content-Type",types[extname(path)]||"application/octet-stream");res.end(await readFile(path));
 }catch{res.writeHead(404).end()}
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const origin="http://127.0.0.1:"+server.address().port;
let browser;
try{
 const engines={chromium,firefox,webkit},engine=process.env.CPIT_BROWSER||"chromium";if(!Object.hasOwn(engines,engine))throw Error("Unknown browser");
 browser=await engines[engine].launch({headless:true});
 for(const width of engine==="chromium"?[320,375,768,1024,1440]:[375,1440]){
 const page=await browser.newPage({viewport:{width,height:900},reducedMotion:"reduce"}),errors=[],requests=[];
 async function audit(state){if(engine!=="chromium"||![375,1440].includes(width))return;await page.addScriptTag({path:axePath});const result=await page.evaluate(async()=>{const r=await window.axe.run(document,{runOnly:{type:"tag",values:["wcag2a","wcag2aa","wcag21a","wcag21aa"]}});return {violations:r.violations.map(v=>({id:v.id,impact:v.impact,targets:v.nodes.map(n=>n.target)})),incomplete:r.incomplete.map(v=>({id:v.id,targets:v.nodes.map(n=>n.target)}))}});console.log("Accessibility "+state+" "+width+" "+JSON.stringify(result));for(const v of result.violations) auditFailures.push({state,width,id:v.id,impact:v.impact,targets:v.targets});}
 async function measure(state){if(engine!=="chromium"||![375,1440].includes(width))return;const m=await page.evaluate(()=>{const n=performance.getEntriesByType("navigation")[0];return {domContentLoadedMs:Math.round(n?.domContentLoadedEventEnd||0),loadMs:Math.round(n?.loadEventEnd||0),decodedHtmlBytes:n?.decodedBodySize||0,viewport:document.documentElement.clientWidth,scrollWidth:document.documentElement.scrollWidth,resources:performance.getEntriesByType("resource").length}});console.log("Local performance "+state+" "+width+" "+JSON.stringify(m));if(m.decodedHtmlBytes>350000)throw Error("HTML exceeds candidate 350 KB budget: "+state);if(m.scrollWidth>m.viewport+2)auditFailures.push({state,width,id:"horizontal-overflow",impact:"layout",targets:[m.scrollWidth,m.viewport]});}
 let failAI=false,staffAccount=null,companyRole=null,ticketState="new",ticketAttempts=[],orderRequests=[],lockedPreview=false,quoteAccepted=false,financeReleased=false,reconciliations=[];
 const quoteVersion="a".repeat(64);
 const ticketId="CPT-2026-0123456789ABCDEF1234",stamp="2026-12-17T10:00:00Z";
 page.on("pageerror",e=>errors.push(e.message));
 await page.route("**/*",async route=>{
 const url=new URL(route.request().url());
 if(url.origin!==origin)return route.abort();
 if(lockedPreview&&url.pathname.startsWith("/api/"))return route.fulfill({status:503,json:{error:"Production candidate is not activated."}});
 if(url.pathname==="/api/ai/access"&&route.request().method()==="POST"){companyRole="billing";return route.fulfill({json:{ok:true}})}
 if(url.pathname==="/api/ai/access"&&route.request().method()==="DELETE"){companyRole=null;return route.fulfill({json:{ok:true}})}
 if(url.pathname==="/api/ai/account"&&companyRole)return route.fulfill({json:{company:{name:"Synthetic Company"},member:{label:"Synthetic member",role:companyRole},allowance:{name:"Synthetic",limit:50,remaining:40},commercialPublicationEnabled:true,sandboxEnabled:false,livePaymentsEnabled:false,orders:[{id:"synthetic-order",kind:"credits",credits:50,amountCents:5000,state:"live_pending"},{id:"synthetic-quote",kind:"credits",credits:50,amountCents:5000,state:"quoted"},{id:"synthetic-service",kind:"service",serviceType:"remote",scope:"Synthetic scope",amountCents:65000,state:"quoted",serviceQuote:{version:quoteVersion,accepted:quoteAccepted,acceptedAt:quoteAccepted?stamp:null}}]}});
 if(url.pathname==="/api/ai/account/accept-quote"&&companyRole==="billing"){assert.deepEqual(route.request().postDataJSON(),{id:"synthetic-service",version:quoteVersion,accepted:true});quoteAccepted=true;return route.fulfill({json:{ok:true}})}
 if(url.pathname==="/api/ai/account/request"&&companyRole==="billing"){orderRequests.push(route.request().postDataJSON());return route.fulfill({json:{ok:true}})}
 if(url.pathname==="/api/tickets"){ticketAttempts.push(route.request().postDataJSON());if(ticketAttempts.length===1)return route.fulfill({status:503,json:{error:"Synthetic temporary failure"}});return route.fulfill({json:{id:ticketId,slaDue:stamp}})}
 if(url.pathname==="/api/track")return route.fulfill({json:{id:ticketId,title:"Synthetic network issue",name:"Synthetic Customer",location:"Remote",priority:"P3",category:"Network / VPN / Firewall",status:ticketState,slaDue:stamp,resolvedAt:stamp,csat:ticketState==="closed"?{rating:5,at:stamp}:null,timeline:[{text:"Synthetic public note",at:stamp,by:"Support"}]}});
 if(url.pathname==="/api/respond"){const d=route.request().postDataJSON();if(d.action==="confirm"){assert.equal(d.rating,5);ticketState="closed"}else if(d.action==="reopen"){assert.equal(d.reason,"Synthetic issue remains");ticketState="reopened"}return route.fulfill({json:{ok:true}})}
 if(url.pathname==="/api/ai/access")return route.fulfill({json:{name:"Synthetic free",remaining:5,limit:5,period:"today"}});
 if(url.pathname==="/api/triage"){
 const data=route.request().postDataJSON();requests.push(data);
 if(failAI)return route.fulfill({status:503,json:{error:"Synthetic AI unavailable"}});
 return route.fulfill({json:{reply:requests.length===1?"Check whether another device can connect.":"Synthetic escalation recommended.",status:requests.length===1?"in_progress":"escalate",ticketTitle:"Synthetic network issue",ticketDescription:"Synthetic network troubleshooting summary",category:"Network / VPN / Firewall",suggestedPriority:"P3",handoffReason:"Synthetic follow-up"}});
 }
 if(staffAccount&&url.pathname==="/api/staff/me")return route.fulfill({json:{account:staffAccount}});
 if(staffAccount&&["/api/staff/tickets","/api/staff/jobs"].includes(url.pathname))return route.fulfill({json:[]});
 if(staffAccount?.role==="admin"&&url.pathname==="/api/staff/commercial"){
 if(route.request().method()==="POST"){const data=route.request().postDataJSON();assert.deepEqual(data,{action:"reconcileLive",id:"synthetic-paid",reference:"123",amountCents:5000,statementReference:"SYNTH-STMT",verified:true});reconciliations.push(data);return route.fulfill({json:{ok:true}})}
 return route.fulfill({json:{period:"2026-12",revenueCents:0,finance:{sandboxPaidCents:0,quotedCents:0,sandboxStatementCents:0,pendingRequests:0,recordedMinutes:0},sandboxCostReport:null,verifiedCostCents:null,companies:[],members:[],orders:[{id:"synthetic-paid",kind:"credits",state:"live_paid",amountCents:5000}],paymentReview:reconciliations.length?[]:[{id:"synthetic-paid",state:"live_paid",kind:"credits",amountCents:5000,ageHours:2,liveReference:"123"}],commercialPublicationEnabled:financeReleased,livePaymentsEnabled:financeReleased}});
 }
 if(staffAccount&&url.pathname==="/api/staff/logout"){staffAccount=null;return route.fulfill({json:{ok:true}})}
 if(url.pathname.startsWith("/api/"))return route.fulfill({status:401,contentType:"application/json",body:JSON.stringify({error:"Synthetic access denied"})});
 return route.continue();
 });
 lockedPreview=true;
 await page.goto(origin+"/staff.html");await page.getByRole("heading",{name:"Staff workspace unavailable"}).waitFor();assert.equal(await page.getByRole("button",{name:"Sign in",exact:true}).count(),0);
 await page.goto(origin+"/account.html");await page.getByRole("heading",{name:"Company account unavailable"}).waitFor();assert.equal(await page.getByRole("button",{name:"Sign in",exact:true}).count(),0);
 for(const path of ["/admin.html","/commercial-admin.html"]){await page.goto(origin+path);await page.getByRole("link",{name:"Open staff workspace"}).waitFor();assert.equal(await page.getByRole("link",{name:"Open staff workspace"}).getAttribute("href"),"/staff.html")}
 lockedPreview=false;
 await page.goto(origin+"/staff.html");
 await page.getByRole("heading",{name:"Individual staff sign in"}).waitFor();await audit("staff-sign-in");await measure("staff-sign-in");
 await page.getByLabel("Email",{exact:true}).fill("synthetic@example.test");
 await page.getByLabel("Password",{exact:true}).fill("synthetic-password");
 await page.getByRole("button",{name:"Sign in",exact:true}).click();
 await page.getByRole("status").filter({hasText:"Synthetic access denied"}).waitFor();
 assert.equal(await page.getByRole("button",{name:"Staff accounts",exact:true}).count(),0);
 await page.goto(origin+"/portal.html");
 await page.getByRole("heading",{name:"Client support"}).waitFor();await audit("portal-log");await measure("portal-log");
 await page.getByRole("link",{name:"Start AI support",exact:true}).waitFor();
 assert.equal(await page.getByRole("link",{name:"Start AI support",exact:true}).getAttribute("href"),"/#triage");
 await page.getByRole("button",{name:"Track a ticket",exact:true}).click();
 assert.equal(new URL(page.url()).hash,"#track");
 await page.getByRole("button",{name:"Log a ticket",exact:true}).click();
 assert.equal(new URL(page.url()).hash,"#log");
 await page.goto(origin+"/");await audit("homepage");await measure("homepage");
 // WebKit's link-tabbing preference is platform-dependent. Alt+Tab reverses
 // that preference (Playwright issue #5609); on a platform that already tabs
 // to links, Alt+Tab can instead skip them. Always test plain Tab first.
 // If necessary, retry on a fresh document with the alternate keyboard key.
 // Never programmatically focus the skip link, traverse past preceding
 // controls, or accept the menu as a substitute for the first tab stop.
 const firstFocus=()=>page.evaluate(()=>({isSkip:document.activeElement===document.querySelector(".skip-link"),tag:document.activeElement?.tagName,id:document.activeElement?.id,text:document.activeElement?.textContent.trim().slice(0,80)}));
 let forwardKey="Tab";
 await page.keyboard.press(forwardKey);
 const plain=await firstFocus();
 let focused=plain;
 if(engine==="webkit"&&!plain.isSkip){
   await page.goto(origin+"/?keyboard=alternate");
   forwardKey="Alt+Tab";
   await page.keyboard.press(forwardKey);
   focused=await firstFocus();
 }
 assert.equal(focused.isSkip,true,engine+" must reach the skip link as the first keyboard stop; "+JSON.stringify({plain,alternate:forwardKey==="Alt+Tab"?focused:null}));
 console.log("Keyboard skip-link first stop: "+engine+" "+width+" with "+forwardKey);
 assert.equal(await page.locator(".skip-link").evaluate(el=>{const r=el.getBoundingClientRect();return r.top>=0&&r.left>=0&&r.bottom<=innerHeight&&r.right<=innerWidth}),true,"Focused skip link must be visible");
 await page.keyboard.press("Enter");assert.equal(await page.evaluate(()=>document.activeElement?.id),"top","Skip link must move keyboard focus to main content");
 const menu=page.locator("#menuToggle");if(await menu.isVisible()){await menu.click();assert.equal(await menu.getAttribute("aria-expanded"),"true");await page.keyboard.press("Escape");assert.equal(await menu.getAttribute("aria-expanded"),"false");assert.equal(await menu.evaluate(e=>document.activeElement===e),true)}
 assert.equal(await page.locator("meta[name=robots]").getAttribute("content"),"noindex, nofollow, noarchive");
 for(const [type,minutes,afterHours] of [["remote",15,false],["remote",45,true],["onsite",75,false],["onsite",60,true]]){const expected=estimateSupport(type,minutes,afterHours);await page.locator("#estimate-type").selectOption(type);await page.locator("#estimate-minutes").fill(String(minutes));await page.locator("#estimate-after").setChecked(afterHours);const actual=await page.locator("#estimate-result").textContent(),display=await page.evaluate(cents=>new Intl.NumberFormat("en-ZA",{style:"currency",currency:"ZAR"}).format(cents/100),expected.amountCents);assert.equal(actual,display+" estimated labour · "+expected.billed+" billable minutes");}
 await page.locator("#estimate-minutes").fill("0");assert.equal(await page.locator("#estimate-result").textContent(),"Enter 15–480 minutes.");await page.locator("#estimate-minutes").fill("60");

 await page.getByRole("link",{name:"Candidate disclosures",exact:true}).click();await page.getByRole("heading",{name:"Candidate data and service disclosures"}).waitFor();await audit("disclosures");await measure("disclosures");
 await page.goto(origin+"/#triage");
 await page.getByLabel("Describe your IT issue").fill("Synthetic Wi-Fi issue");
 await page.locator("#triageSend").click();
 await page.getByText("Check whether another device can connect.",{exact:true}).waitFor();
 await page.getByLabel("Describe your IT issue").fill("Another device also fails");
 await page.locator("#triageSend").click();
 await page.getByText("Synthetic escalation recommended.",{exact:true}).waitFor();
 assert.equal(requests.length,2);assert.deepEqual(requests[1].messages.map(x=>x.role),["user","assistant","user"]);
 await page.locator("#triageCreateTicket").click();
 await page.waitForURL("**/portal.html#log");
 assert.equal(await page.locator("textarea").inputValue(),"Synthetic network troubleshooting summary");assert.equal(await page.evaluate(()=>sessionStorage.getItem("cpt.aiTriageDraft")),null);
 await page.getByLabel("Your name").fill("Synthetic Customer");await page.getByLabel("Email",{exact:true}).fill("synthetic@example.test");
 await page.getByRole("button",{name:"Submit ticket"}).click();await page.getByRole("alert").filter({hasText:"Synthetic temporary failure"}).waitFor();
 await page.getByRole("button",{name:"Submit ticket"}).click();await page.getByRole("heading",{name:"Ticket logged: "+ticketId}).waitFor();assert.equal(ticketAttempts[0].requestId,ticketAttempts[1].requestId);
 ticketState="resolved";await page.getByRole("button",{name:"Track this ticket"}).click();await page.getByRole("heading",{name:"Is everything working?"}).waitFor();await audit("ticket-resolved");await page.getByLabel("Reason for reopening").fill("Synthetic issue remains");await page.getByRole("button",{name:"Reopen ticket"}).click();await page.getByText("Reopened and re-dispatched",{exact:true}).waitFor();
 ticketState="resolved";await page.getByRole("button",{name:"Look up"}).click();await page.getByRole("button",{name:"5 star",exact:true}).click();assert.equal(await page.getByRole("button",{name:"5 star",exact:true}).getAttribute("aria-pressed"),"true");await page.getByRole("button",{name:"Confirm resolution"}).click();await page.getByRole("heading",{name:"Post-incident verification certificate"}).waitFor();
 await page.goto(origin+"/account.html");await page.getByLabel("Company access credential").waitFor();await audit("account-sign-in");await measure("account-sign-in");await page.getByLabel("Company access credential").fill("synthetic-credential");await page.getByRole("button",{name:"Sign in",exact:true}).click();await page.getByRole("heading",{name:"Synthetic Company"}).waitFor();await audit("account-billing");await page.getByText("Payment verification pending — contact support before retrying",{exact:false}).waitFor();assert.equal(await page.getByRole("button",{name:/Pay with PayFast|Test with PayFast/}).count(),0);const accept=page.getByRole("button",{name:"Accept this quotation"});assert.equal(await accept.isDisabled(),true);await page.getByLabel("I accept this quoted scope and amount. This is not payment confirmation.").check();await accept.click();await page.getByText("Quotation accepted on",{exact:false}).waitFor();assert.equal(quoteAccepted,true);await Promise.all([page.waitForResponse(r=>new URL(r.url()).pathname==="/api/ai/account/request"&&r.ok()),page.getByRole("button",{name:"Request quote",exact:true}).click()]);await page.getByRole("button",{name:"Request quote",exact:true}).waitFor();assert.equal(orderRequests[0].credits,50);companyRole="support";await page.reload();await page.getByText("Contact your company billing contact to request additional credits.").waitFor();assert.equal(await page.getByRole("button",{name:"Request quote",exact:true}).count(),0);
 await page.goto(origin+"/#triage");
 failAI=true;
 await page.getByLabel("Describe your IT issue").fill("Synthetic Outlook failure");
 await page.locator("#triageSend").click();
 await page.locator("#triageError").filter({hasText:"Synthetic AI unavailable"}).waitFor();
 assert.equal(await page.locator("#triageMessage").inputValue(),"Synthetic Outlook failure");
 assert.equal(await page.locator("#selfHelp").getAttribute("open"),"");
 await page.locator("#triageCreateTicket").click();
 await page.waitForURL("**/portal.html#log");
 assert.match(await page.locator("textarea").inputValue(),/AI unavailable; not diagnosed/);await page.getByText("Customer-reported draft; not diagnosed by AI.",{exact:false}).waitFor();await page.getByRole("button",{name:"Discard draft"}).click();assert.equal(await page.locator("textarea").inputValue(),"");
 staffAccount={id:"synthetic-engineer",name:"Synthetic Engineer",role:"engineer",mustChange:false,mfaEnabled:true};
 await page.goto(origin+"/staff.html");
 await page.getByRole("heading",{name:"Management overview"}).waitFor();await audit("engineer-overview");
 await page.getByRole("button",{name:"Support tickets",exact:true}).waitFor();
 assert.equal(await page.getByRole("button",{name:"Staff accounts",exact:true}).count(),0);
 assert.equal(await page.getByRole("button",{name:"Commercial & finance",exact:true}).count(),0);
 await page.getByRole("button",{name:"Sign out",exact:true}).click();
 await page.getByRole("heading",{name:"Individual staff sign in"}).waitFor();
 staffAccount={id:"synthetic-pending",name:"Synthetic Pending",role:"admin",mustChange:true,mfaEnabled:false};
 await page.reload();
 await page.getByRole("heading",{name:"Replace temporary password"}).waitFor();
 assert.equal(await page.getByRole("button",{name:"Staff accounts",exact:true}).count(),0);
 staffAccount={...staffAccount,mustChange:false};
 await page.reload();
 await page.getByRole("heading",{name:"Set up authenticator MFA"}).waitFor();
 assert.equal(await page.getByRole("button",{name:"Staff accounts",exact:true}).count(),0);
 staffAccount={id:"synthetic-admin",name:"Synthetic Admin",role:"admin",mustChange:false,mfaEnabled:true};await page.reload();
 await page.getByRole("heading",{name:"Management overview"}).waitFor();await page.getByRole("button",{name:"Commercial & finance",exact:true}).click();
 await page.getByText("Live reconciliation is locked.",{exact:false}).waitFor();assert.equal(await page.getByRole("button",{name:"Reconcile payment",exact:true}).count(),0);
 financeReleased=true;await page.getByRole("button",{name:"Commercial & finance",exact:true}).click();await page.getByRole("button",{name:"Reconcile payment",exact:true}).waitFor();
 await page.getByLabel("Provider payment reference",{exact:true}).fill("123");await page.getByLabel("Independent statement amount (ZAR)").fill("50");await page.getByLabel("Independent statement reference",{exact:true}).fill("SYNTH-STMT");await page.getByLabel("I independently verified the provider payment and statement.").check();
 await page.getByRole("button",{name:"Reconcile payment",exact:true}).click();await page.getByText("No payment records awaiting review.").waitFor();assert.equal(reconciliations.length,1);
 assert.deepEqual(errors,[]);
 await page.close();
 console.log("Synthetic browser smoke passed at width "+width+" ("+engine+")");
 }
if(auditFailures.length){console.error("Candidate accessibility/layout findings: "+JSON.stringify(auditFailures));throw Error("Candidate accessibility/layout gate failed: "+auditFailures.length+" findings");}
}finally{await browser?.close();await new Promise(r=>server.close(r))}
