// Offline verification only. Never deploys, reads environment secrets or calls providers.
import {spawnSync,execFileSync} from "node:child_process";
import {readFile,readdir} from "node:fs/promises";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
const root=fileURLToPath(new URL("../",import.meta.url));
const git=args=>execFileSync("git",args,{cwd:root,encoding:"utf8"}).trim();
const branch=git(["branch","--show-current"]);
if(branch!=="core-build-readiness")throw Error("Switch to core-build-readiness first.");
if(git(["status","--porcelain","--untracked-files=normal"]))throw Error("Working tree is not clean. Review local changes; do not reset them automatically.");
console.log("Core build revision:",git(["rev-parse","HEAD"]),"Node:",process.version);
const testEnv=Object.fromEntries(Object.entries(process.env).filter(([name])=>! /^(?:OPENAI_|PAYFAST_|CPIT_|NETLIFY_|ADMIN_|AI_|SESSION_SECRET$|GITHUB_TOKEN$|GH_TOKEN$)/i.test(name)));
const run=(args,options={})=>{const r=spawnSync(process.execPath,args,{cwd:root,env:testEnv,stdio:options.input===undefined?"inherit":["pipe","inherit","inherit"],...options});if(r.error||r.status!==0)throw Error("Verification failed: "+args.join(" "))};
const files=(dir,ext)=>readdir(join(root,dir)).then(names=>names.filter(n=>n.endsWith(ext)).sort().map(n=>join(dir,n)));
for(const dir of ["netlify/lib","netlify/functions","scripts"])for(const path of await files(dir,".mjs"))run(["--check",path]);
for(const path of await files("public",".js"))run(["--check",path]);
let inline=0;
for(const path of await files("public",".html")){
 const html=await readFile(join(root,path),"utf8");
 for(const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)){
 if(/\bsrc\s*=/i.test(m[1]))continue;
 const type=m[1].match(/\btype\s*=\s*["']([^"']+)["']/i)?.[1];
 if(type&&!["module","text/javascript","application/javascript"].includes(type))continue;
 console.log("Checking inline JavaScript:",path);
 run(type==="module"?["--input-type=module","--check"]:["--check"],{input:m[2]});inline++;
 }
}
const tests=await files("tests",".test.mjs");if(!tests.length)throw Error("No unit tests");
console.log("Inline scripts checked:",inline,"Unit test files:",tests.length);
run(["--test",...tests]);
if(process.argv.includes("--browser")){
 for(const engine of ["chromium","firefox","webkit"])run(["tests/browser-smoke.mjs"],{env:{...testEnv,CPIT_BROWSER:engine}});
}else console.log("Browser smoke not run. Use --browser with installed pinned Playwright and axe-core dependencies.");
console.log("Offline verification complete. No deployment or provider action performed.");
