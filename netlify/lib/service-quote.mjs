// Candidate service quotation acceptance. No provider calls or storage access.
import {createHash} from "node:crypto";
export function serviceQuoteSnapshot(o){
 if(o?.kind!=="service"||typeof o.id!=="string"||typeof o.companyId!=="string"||!["remote","onsite","project"].includes(o.serviceType)||typeof o.scope!=="string"||!o.scope.trim()||!Number.isSafeInteger(o.amountCents)||o.amountCents<1||o.currency!=="ZAR"||typeof o.quotedAt!=="string"||!Number.isFinite(Date.parse(o.quotedAt)))return null;
 return {orderId:o.id,companyId:o.companyId,serviceType:o.serviceType,scope:o.scope,amountCents:o.amountCents,currency:o.currency,quotedAt:o.quotedAt,sourceTicketId:o.sourceTicketId??null};
}
export function serviceQuoteVersion(o){
 const snapshot=serviceQuoteSnapshot(o);
 return snapshot?createHash("sha256").update(JSON.stringify(snapshot)).digest("hex"):null;
}
export function serviceQuoteAccepted(o){
 const snapshot=serviceQuoteSnapshot(o),version=serviceQuoteVersion(o),a=o?.quoteAcceptance;
 return !!(snapshot&&version&&a&&a.version===version&&JSON.stringify(a.snapshot)===JSON.stringify(snapshot)&&typeof a.memberId==="string"&&/^[a-f0-9]{24}$/.test(a.memberId)&&typeof a.acceptedAt==="string"&&Number.isFinite(Date.parse(a.acceptedAt))&&Date.parse(a.acceptedAt)>=Date.parse(snapshot.quotedAt));
}
export const servicePaymentPermitted=o=>o?.kind!=="service"||serviceQuoteAccepted(o);
export function serviceQuoteView(o){
 const version=serviceQuoteVersion(o);if(!version)return null;
 const accepted=serviceQuoteAccepted(o);
 return {version,accepted,acceptedAt:accepted?o.quoteAcceptance.acceptedAt:null,reviewRequired:!!o.quoteAcceptance&&!accepted};
}
