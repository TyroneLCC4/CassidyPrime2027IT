import {inspectBusinessRecords} from "./production-backup.mjs";
// Aggregate diagnostics only; do not expose customer identifiers in reports.
export function assessLegacyCompatibility(records){
 const manifest=inspectBusinessRecords(records),tickets=new Map(),clients=new Map(),issues={ticketShape:0,clientShape:0,auditShape:0,missingClient:0,missingTicket:0,ownershipMismatch:0,unlinkedTicket:0,duplicateLinks:0};
 const date=v=>typeof v==="string"&&Number.isFinite(Date.parse(v)),str=v=>typeof v==="string",nonempty=v=>str(v)&&v.trim().length>0;
 for(const r of records){
 const d=r.data;
 if(r.store==="tickets"){
 tickets.set(r.key,d);
 if(d.id!==r.key||!nonempty(d.email)||d.email!==d.email.toLowerCase()||!nonempty(d.title)||!str(d.description)||!["new","in_progress","resolved","reopened","closed"].includes(d.status)||!["P1","P2","P3","P4"].includes(d.priority)||!date(d.created)||!date(d.updated)||!date(d.slaDue)||!Array.isArray(d.timeline)||d.timeline.some(e=>!e||!date(e.at)||!str(e.by)||!str(e.text)||typeof e.public!=="boolean")||(d.csat!=null&&(!Number.isInteger(d.csat.rating)||d.csat.rating<1||d.csat.rating>5||!date(d.csat.at))))issues.ticketShape++;
 }else if(r.store==="clients"){
 clients.set(r.key,d);
 if(d.email!==r.key||!Array.isArray(d.tickets)||d.tickets.some(x=>!str(x)))issues.clientShape++;
 }else if(!date(d.at)||!nonempty(d.who)||!nonempty(d.action)||!str(d.target))issues.auditShape++;
 }
 for(const [id,t] of tickets){const c=clients.get(t.email);if(!c)issues.missingClient++;else if(!Array.isArray(c.tickets)||!c.tickets.includes(id))issues.unlinkedTicket++;}
 for(const [email,c] of clients){if(!Array.isArray(c.tickets))continue;const seen=new Set();for(const id of c.tickets){if(seen.has(id)){issues.duplicateLinks++;continue}seen.add(id);const t=tickets.get(id);if(!t)issues.missingTicket++;else if(t.email!==email)issues.ownershipMismatch++;}}
 return {manifest,issues,compatible:Object.values(issues).every(n=>n===0),modifiedRecords:0};
}
