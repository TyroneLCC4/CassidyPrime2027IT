// Read-only release preparation. No network, no deployment, no environment values or file writes.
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
console.log("Preparation only: no headers written, policy enforced, network opened or production action performed.");
