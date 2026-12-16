// Executable offline inspection only. No production write path is enabled.
import {readFile} from "node:fs/promises";
import {openOperatorPlan} from "../netlify/lib/operator-plan.mjs";
const [mode,file]=process.argv.slice(2),key=process.env.CPIT_OPERATOR_PLAN_KEY;
if(mode!=="inspect")throw Error("Production operator execution is locked in this candidate.");
if(!file||!/^[a-f0-9]{64}$/i.test(key||""))throw Error("Require encrypted plan and separate key");
const plan=openOperatorPlan(JSON.parse(await readFile(file,"utf8")),Buffer.from(key,"hex"));
if(plan.executionAuthorized!==false)throw Error("Unexpected authorization state");
console.log(JSON.stringify({kind:plan.kind,siteId:plan.siteId,incident:plan.incident,executionAuthorized:false}));
