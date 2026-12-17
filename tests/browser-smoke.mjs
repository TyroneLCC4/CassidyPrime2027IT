import {chromium} from "playwright";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {resolve,extname} from "node:path";
const root=resolve("public"),server=createServer(async(req,res)=>{
 try{const path=resolve(root,"."+new URL(req.url,"http://localhost").pathname.replace(/^\/$/,"/index.html"));
 if(!path.startsWith(root+"/")){res.writeHead(403).end();return}
 const types={".html":"text/html",".js":"text/javascript",".css":"text/css",".png":"image/png",".svg":"image/svg+xml"};
 res.setHeader("Content-Type",types[extname(path)]||"application/octet-stream");res.end(await readFile(path));
 }catch{res.writeHead(404).end()}
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const origin="http://127.0.0.1:"+server.address().port;
let browser;
try{
 browser=await chromium.launch({headless:true});
 for(const width of [375,1440]){
 const page=await browser.newPage({viewport:{width,height:900}}),errors=[],requests=[];
 let failAI=false,staffAccount=null;
 page.on("pageerror",e=>errors.push(e.message));
 await page.route("**/*",async route=>{
 const url=new URL(route.request().url());
 if(url.origin!==origin)return route.abort();
 if(url.pathname==="/api/ai/access")return route.fulfill({json:{name:"Synthetic free",remaining:5,limit:5,period:"today"}});
 if(url.pathname==="/api/triage"){
 const data=route.request().postDataJSON();requests.push(data);
 if(failAI)return route.fulfill({status:503,json:{error:"Synthetic AI unavailable"}});
 return route.fulfill({json:{reply:requests.length===1?"Check whether another device can connect.":"Synthetic escalation recommended.",status:requests.length===1?"in_progress":"escalate",ticketTitle:"Synthetic network issue",ticketDescription:"Synthetic network troubleshooting summary",category:"Network / VPN / Firewall",suggestedPriority:"P3",handoffReason:"Synthetic follow-up"}});
 }
 if(staffAccount&&url.pathname==="/api/staff/me")return route.fulfill({json:{account:staffAccount}});
 if(staffAccount&&["/api/staff/tickets","/api/staff/jobs"].includes(url.pathname))return route.fulfill({json:[]});
 if(staffAccount&&url.pathname==="/api/staff/logout"){staffAccount=null;return route.fulfill({json:{ok:true}})}
 if(url.pathname.startsWith("/api/"))return route.fulfill({status:401,contentType:"application/json",body:JSON.stringify({error:"Synthetic access denied"})});
 return route.continue();
 });
 await page.goto(origin+"/staff.html");
 await page.getByRole("heading",{name:"Individual staff sign in"}).waitFor();
 await page.getByLabel("Email",{exact:true}).fill("synthetic@example.test");
 await page.getByLabel("Password",{exact:true}).fill("synthetic-password");
 await page.getByRole("button",{name:"Sign in",exact:true}).click();
 await page.getByRole("status").filter({hasText:"Synthetic access denied"}).waitFor();
 assert.equal(await page.getByRole("button",{name:"Staff accounts",exact:true}).count(),0);
 await page.goto(origin+"/portal.html");
 await page.getByRole("heading",{name:"Client support"}).waitFor();
 await page.getByRole("link",{name:"Start AI support",exact:true}).waitFor();
 assert.equal(await page.getByRole("link",{name:"Start AI support",exact:true}).getAttribute("href"),"/#triage");
 await page.getByRole("button",{name:"Track a ticket",exact:true}).click();
 assert.equal(new URL(page.url()).hash,"#track");
 await page.getByRole("button",{name:"Log a ticket",exact:true}).click();
 assert.equal(new URL(page.url()).hash,"#log");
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
 assert.equal(await page.locator("textarea").inputValue(),"Synthetic network troubleshooting summary");
 await page.goto(origin+"/#triage");
 failAI=true;
 await page.getByLabel("Describe your IT issue").fill("Synthetic Outlook failure");
 await page.locator("#triageSend").click();
 await page.locator("#triageError").filter({hasText:"Synthetic AI unavailable"}).waitFor();
 assert.equal(await page.locator("#triageMessage").inputValue(),"Synthetic Outlook failure");
 assert.equal(await page.locator("#selfHelp").getAttribute("open"),"");
 await page.locator("#triageCreateTicket").click();
 await page.waitForURL("**/portal.html#log");
 assert.match(await page.locator("textarea").inputValue(),/AI unavailable; not diagnosed/);
 staffAccount={id:"synthetic-engineer",name:"Synthetic Engineer",role:"engineer",mustChange:false,mfaEnabled:true};
 await page.goto(origin+"/staff.html");
 await page.getByRole("heading",{name:"Management overview"}).waitFor();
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
 assert.deepEqual(errors,[]);
 await page.close();
 console.log("Synthetic browser smoke passed at width "+width);
 }
}finally{await browser?.close();await new Promise(r=>server.close(r))}
