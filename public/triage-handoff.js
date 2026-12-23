// Same-tab, one-use customer-reviewed handoff. No network or persistent customer storage.
export const DRAFT_KEY="cpt.aiTriageDraft";
export const DRAFT_TTL_MS=15*60*1000;
const categories=["Microsoft 365 & Exchange","Azure / GCP Cloud","Network / VPN / Firewall","Cybersecurity & EDR","Endpoint / Hardware & OS","Active Directory / Entra ID"];
const clip=(v,n)=>typeof v==="string"?v.trim().slice(0,n):"";
export function prepareDraft(d,now=Date.now()){
 if(!d||typeof d!=="object"||!Number.isSafeInteger(now)||now<0)return null;
 const description=clip(d.description,3000);if(!description)return null;
 return {version:1,createdAt:now,expiresAt:now+DRAFT_TTL_MS,title:clip(d.title,140)||"IT support request",description,category:categories.includes(d.category)?d.category:"Endpoint / Hardware & OS",priority:["P1","P2","P3","P4"].includes(d.priority)?d.priority:"P3",source:d.source==="ai-assisted"?"ai-assisted":"customer-reported"};
}
export function saveDraft(storage,d,now=Date.now()){
 const draft=prepareDraft(d,now);if(!draft)throw Error("No reviewable support draft.");
 storage.setItem(DRAFT_KEY,JSON.stringify(draft));return draft;
}
export function clearDraft(storage){storage.removeItem(DRAFT_KEY)}
export function takeDraft(storage,now=Date.now()){
 const raw=storage.getItem(DRAFT_KEY);clearDraft(storage);if(!raw)return null;
 try{
 const d=JSON.parse(raw);
 if(d?.version!==1||!Number.isSafeInteger(d.createdAt)||!Number.isSafeInteger(now)||d.createdAt>now||d.expiresAt!==d.createdAt+DRAFT_TTL_MS||now>=d.expiresAt)return null;
 return prepareDraft(d,d.createdAt);
 }catch{return null}
}
