import {readFile} from "node:fs/promises";
import {inspectProductionTrust} from "../netlify/lib/production-trust.mjs";
const [file,siteId,...extra]=process.argv.slice(2);
if(!file||!siteId||extra.length)throw Error("Usage: node scripts/inspect-production-trust.mjs manifest.json independently-confirmed-site-id");
console.log(JSON.stringify(inspectProductionTrust(JSON.parse(await readFile(file,"utf8")),siteId),null,2));
