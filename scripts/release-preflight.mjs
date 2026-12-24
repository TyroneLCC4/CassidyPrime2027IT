// Read-only release preparation. Default: no network or writes. Optional CSP rehearsal uses loopback only; no deployment or provider calls.
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {readdir,readFile,stat} from "node:fs/promises";
import {join,relative,sep} from "node:path";
import {fileURLToPath} from "node:url";
const root=fileURLToPath(new URL("../",import.meta.url));
const accepted="9ac7f9f0c545041499978f551777c22d913f4585";
const git=(args)=>execFileSync("git",args,{cwd:root,encoding:"utf8"}).trim();
if(git(["branch","--show-current"])!=="core-build-readiness")throw Error("Use core-build-readiness only.");
if(git(["status","--porcelain","--untracked-files=normal"]))throw Error("Working tree is not clean; preserve and review local changes.");
const revision=git(["rev-parse","HEAD"]);
const changed=git(["diff","--name-only",accepted,"HEAD"]).split(/\r?\n/).filter(Boolean);
const allowed=p=>p.startsWith("docs/")||p==="scripts/release-preflight.mjs";
const unexpected=changed.filter(p=>!allowed(p));
if(unexpected.length)throw Error("Accepted application differs: "+unexpected.join(", ")+"; fresh regression required.");
const read=p=>readFile(join(root,p),"utf8");
const api=await read("netlify/functions/api.mjs"),worker=await read("netlify/functions/reconcile.mjs"),ai=await read("netlify/lib/production-ai-policy.mjs"),payment=await read("netlify/lib/production-payment.mjs"),commercial=await read("netlify/lib/commercial-publication.mjs"),config=await read("netlify.toml");
const firstLock=api.indexOf('return J({error:"Production candidate is not activated."},503);');
const identity=api.indexOf("if(!productionIdentity(req,process.env))");
if(firstLock<0||identity<0||firstLock>=identity||!worker.includes("status:503")||!ai.includes("AI_RELEASE_APPROVED=false")||!payment.includes("PAYMENTS_RELEASE_APPROVED=false")||!commercial.includes("COMMERCIAL_RELEASE_APPROVED=false"))throw Error("One or more expected candidate source locks missing; stop.");
if(!config.includes('X-Robots-Tag = "noindex, nofollow, noarchive"'))throw Error("Candidate indexing guard missing.");
const publicRoot=join(root,"public"),rows=[],hashes=new Set(),pages=[];
async function walk(dir){
 for(const ent of (await readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){
  const full=join(dir,ent.name),path=relative(publicRoot,full).split(sep).join("/");
  if(ent.isSymbolicLink())throw Error("Unexpected symbolic link: "+path);
  if(ent.isDirectory()){await walk(full);continue}
  if(!ent.isFile())throw Error("Unexpected public entry: "+path);
  if(path==="_headers")throw Error("Unexpected generated _headers; review without deleting user files.");
  const size=(await stat(full)).size;rows.push({path,bytes:size});
  if(!path.endsWith(".html"))continue;
  const html=(await readFile(full,"utf8")).replace(/\r\n?/g,"\n");
  let count=0;
  for(const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)){
   if(/\bsrc\s*=/i.test(m[1]))continue;
   const type=m[1].match(/\btype\s*=\s*["']([^"']+)["']/i)?.[1]?.toLowerCase();
   if(type&&!["module","text/javascript","application/javascript"].includes(type))continue;
   hashes.add("'sha256-"+createHash("sha256").update(m[2],"utf8").digest("base64")+"'");
   count++;
  }
  pages.push({path,inlineScripts:count,bytes:size,overProposedHtmlBudget:size>350000});
 }
}
await walk(publicRoot);
if(!hashes.size)throw Error("No inline script hashes found; review source.");
const policy=["default-src 'none'","script-src 'self' "+[...hashes].sort().join(" "),"script-src-attr 'none'","style-src 'self' 'unsafe-inline' https://fonts.googleapis.com","font-src 'self' https://fonts.gstatic.com","img-src 'self' data:","connect-src 'self'","object-src 'none'","base-uri 'self'","frame-ancestors 'none'","form-action 'self'","worker-src 'self'"].join("; ");
console.log(JSON.stringify({revision,acceptedApplication:accepted,applicationDiff:"none",sourceLocks:"present (static check, not runtime proof)",candidateIndexing:"noindex",publicFiles:rows.length,totalPublicBytes:rows.reduce((n,x)=>n+x.bytes,0),largestFiles:rows.sort((a,b)=>b.bytes-a.bytes).slice(0,10),pages,inlineScriptHashes:hashes.size,reportOnlyPolicyProposal:policy,executionAuthorized:false,releaseAuthorized:false,remaining:["manual contrast","exact-revision hosted headers and performance","credential isolation","staff custody and recovery","business backup and restore","commercial/legal sign-off","live AI/payment acceptance","approved activation revision and cutover"]},null,2));
if(!process.argv.includes("--local-csp"))console.log("Preparation only: no headers written, policy enforced, network opened or production action performed.");
else{
 // Use the exact proposed policy on an ephemeral loopback server, never a hosted site.
 const {createServer}=await import("node:http"),{chromium}=await import("playwright"),{default:assert}=await import("node:assert/strict");
 const {extname}=await import("node:path");
 const files=new Set(rows.map(x=>x.path));
 const types={".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".png":"image/png",".svg":"image/svg+xml",".ico":"image/x-icon",".xml":"application/xml; charset=utf-8",".txt":"text/plain; charset=utf-8"};
 let mode="report-only";
 const server=createServer(async(req,res)=>{
  try{
   if(req.headers.host!=="127.0.0.1:"+server.address().port){res.writeHead(403).end();return;}
   const url=new URL(req.url,"http://127.0.0.1");
   res.setHeader("Cache-Control","no-store");
   if(url.pathname.startsWith("/api/")){res.writeHead(503,{"Content-Type":"application/json"}).end(JSON.stringify({error:"Production candidate is not activated."}));return;}
   if(req.method!=="GET"&&req.method!=="HEAD"){res.writeHead(405).end();return;}
   const key=url.pathname==="/"?"index.html":url.pathname.slice(1);
   const header=mode==="enforce"?"Content-Security-Policy":"Content-Security-Policy-Report-Only";
   res.setHeader(header,policy);res.setHeader("X-Robots-Tag","noindex, nofollow, noarchive");
   if(key==="__csp-negative-control.html"){
    res.writeHead(200,{"Content-Type":"text/html; charset=utf-8"}).end('<!doctype html><title>Offline CSP control</title><script>window.__offlineCspControl = true;</script>');return;
   }
   if(!files.has(key)){res.writeHead(404).end();return;}
   res.writeHead(200,{"Content-Type":types[extname(key)]||"application/octet-stream"}).end(req.method==="HEAD"?undefined:await readFile(join(publicRoot,key)));
  }catch{if(!res.headersSent)res.writeHead(500);res.end();}
 });
 await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(0,"127.0.0.1",resolve);});
 const origin="http://127.0.0.1:"+server.address().port;
 let browser;const results=[];
 try{
  browser=await chromium.launch({headless:true});
  for(mode of ["report-only","enforce"]){
   const context=await browser.newContext({viewport:{width:375,height:900},reducedMotion:"reduce",serviceWorkers:"block"});
   const external=new Set();
   await context.route("**/*",route=>{const u=new URL(route.request().url());if(u.origin===origin)return route.continue();if(u.protocol==="data:"||u.protocol==="blob:")return route.continue();external.add(u.origin);return route.abort();});
   await context.addInitScript(()=>{window.__offlineCspEvents=[];window.addEventListener("securitypolicyviolation",e=>window.__offlineCspEvents.push({directive:e.effectiveDirective,blocked:e.blockedURI,disposition:e.disposition}));});
   const page=await context.newPage();
   const errors=[];page.on("pageerror",e=>errors.push(e.message));
   // Verify that the event capture works and enforcement actually blocks an
   // unapproved inline script. The sentinel is served only by this test server.
   await page.goto(origin+"/__csp-negative-control.html");
   await page.waitForFunction(()=>window.__offlineCspEvents.some(e=>e.directive.startsWith("script-src")&&e.blocked==="inline"),{},{timeout:10000});
   assert.equal(await page.evaluate(()=>window.__offlineCspControl===true),mode==="report-only","Negative control must execute only under report-only");
   assert.ok((await page.evaluate(()=>window.__offlineCspEvents)).some(e=>e.disposition===(mode==="enforce"?"enforce":"report")));
   for(const width of [375,1440]){
    await page.setViewportSize({width,height:900});
    for(const item of pages){
     errors.length=0;
     const response=await page.goto(origin+"/"+item.path,{waitUntil:"load"});
     assert.equal(response.status(),200,item.path);
     assert.equal(await response.headerValue(mode==="enforce"?"content-security-policy":"content-security-policy-report-only"),policy);
     if(item.path==="index.html"){
      await page.waitForFunction(()=>document.querySelector("#year")?.textContent===String(new Date().getFullYear()));
      await page.waitForFunction(()=>document.querySelector("#aiAllowance")?.textContent==="Production candidate is not activated.");
      await page.locator("#estimate-type").selectOption("remote");
      await page.locator("#estimate-minutes").fill("30");
      await page.waitForFunction(()=>document.querySelector("#estimate-result")?.textContent.includes("30 billable minutes"));
     }else if(item.path==="portal.html"){
      await page.getByRole("heading",{name:"Client support"}).waitFor();
      await page.getByRole("button",{name:"Track a ticket",exact:true}).click();
      assert.equal(new URL(page.url()).hash,"#track");
     }else if(item.path==="staff.html")await page.getByRole("heading",{name:"Staff workspace unavailable"}).waitFor();
     else if(item.path==="account.html")await page.getByRole("heading",{name:"Company account unavailable"}).waitFor();
     else if(["admin.html","commercial-admin.html"].includes(item.path))await page.getByRole("link",{name:"Open staff workspace"}).waitFor();
     // Allow queued browser CSP events to reach the listener.
     await page.waitForTimeout(150);
     const violations=await page.evaluate(()=>window.__offlineCspEvents);
     const layout=await page.evaluate(()=>({viewport:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}));
     results.push({mode,width,page:item.path,violations:violations.length,pageErrors:errors.length,overflow:layout.scroll>layout.viewport+2});
     assert.deepEqual(violations,[],mode+" "+item.path+" "+width+" CSP violations");
     assert.deepEqual(errors,[],mode+" "+item.path+" "+width+" runtime errors");
     assert.ok(layout.scroll<=layout.viewport+2,mode+" "+item.path+" "+width+" horizontal overflow");
     console.log("Local CSP PASS:",mode,width,item.path);
    }
   }
   console.log("External destinations intercepted without network:",JSON.stringify([...external].sort()));
   await context.close();
  }
  console.log(JSON.stringify({localCspChecks:results.length,negativeControls:2,policyEnforcedLocallyOnly:true,hostedCspVerified:false,releaseAuthorized:false},null,2));
 }finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
 console.log("Local CSP rehearsal complete. No hosted header, deployment or provider action performed.");
}
