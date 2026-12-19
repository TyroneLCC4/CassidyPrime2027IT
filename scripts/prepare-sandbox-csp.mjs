// Sandbox-only CSP preparation. No deployment, no external reporting.
import {createHash} from "node:crypto";
import {readdir,readFile,writeFile} from "node:fs/promises";
import {execFileSync} from "node:child_process";
import {resolve} from "node:path";
const branch=execFileSync("git",["branch","--show-current"],{encoding:"utf8"}).trim();
if(branch!=="sandbox-storage-isolation")throw Error("Run only on sandbox-storage-isolation");
const publicDir=resolve("public"),hashes=new Set();
for(const name of (await readdir(publicDir)).filter(n=>n.endsWith(".html")).sort()){
 const html=(await readFile(resolve(publicDir,name),"utf8")).replace(/\r\n?/g,"\n");
 for(const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)){
  if(/\bsrc\s*=/i.test(m[1]))continue;
  hashes.add("'sha256-"+createHash("sha256").update(m[2],"utf8").digest("base64")+"'");
 }
}
const policy=["default-src 'none'","script-src 'self' "+[...hashes].sort().join(" "),"script-src-attr 'none'","style-src 'self' 'unsafe-inline' https://fonts.googleapis.com","font-src 'self' https://fonts.gstatic.com","img-src 'self' data:","connect-src 'self'","object-src 'none'","base-uri 'self'","frame-ancestors 'none'","form-action 'self'","worker-src 'self'"].join("; ");
const path=resolve(publicDir,"_headers");
if(process.argv.includes("--write")){
 await writeFile(path,"/*\n  Content-Security-Policy-Report-Only: "+policy+"\n",{flag:"wx"});
 console.log("Created sandbox-only public/_headers. Remove after draft deployment; never commit this generated file.");
}else console.log(policy);
console.log("Inline script hash count:",hashes.size);
