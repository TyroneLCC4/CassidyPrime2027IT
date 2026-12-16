// Offline plan preparation only; never reads or writes Netlify.
import {readFile,writeFile} from "node:fs/promises";
import {sealOperatorPlan} from "../netlify/lib/operator-plan.mjs";
const [input,output]=process.argv.slice(2),key=process.env.CPIT_OPERATOR_PLAN_KEY;
if(!input||!output||!/^[a-f0-9]{64}$/i.test(key||""))throw Error("Require input plan, new output path and separate 64-hex key");
const plan=JSON.parse(await readFile(input,"utf8"));
await writeFile(output,JSON.stringify(sealOperatorPlan(plan,Buffer.from(key,"hex"))),{flag:"wx",mode:0o600});
console.log("Encrypted operator plan prepared; execution not authorized.");
