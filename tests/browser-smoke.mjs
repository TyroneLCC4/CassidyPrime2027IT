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
 const page=await browser.newPage({viewport:{width,height:900}}),errors=[];
 page.on("pageerror",e=>errors.push(e.message));
 await page.route("**/*",async route=>{
 const url=new URL(route.request().url());
 if(url.origin!==origin)return route.abort();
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
 assert.deepEqual(errors,[]);
 await page.close();
 console.log("Synthetic browser smoke passed at width "+width);
 }
}finally{await browser?.close();await new Promise(r=>server.close(r))}
