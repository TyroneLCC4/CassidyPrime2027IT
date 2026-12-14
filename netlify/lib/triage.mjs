import { relevantArticles } from "../../public/support-knowledge.js";
export function guideContext(messages) {
  const matches = relevantArticles(messages.filter(m=>m.role==="user").map(m=>m.content).join(" "));
  return matches.length ? "\nCandidate low-risk reference checks (not business policy; use only when relevant):\n"+matches.map(a=>a.title+": "+a.checks.join(" ")).join("\n") : "";
}
export function urgency(status, category) {
  return status==="escalate" && category==="Cybersecurity & EDR" ? "P2" : "P3";
}
export function providerFailure(status, code) {
  // Never echo provider messages, key material, or customer content to clients.
  if(status===401 || status===403) return "AI_AUTH";
  if(status===429 && code==="insufficient_quota") return "AI_QUOTA";
  if(status===429) return "AI_RATE_LIMIT";
  if(status===404 || code==="model_not_found") return "AI_MODEL";
  if(status===400) return "AI_REQUEST";
  return "AI_PROVIDER";
}
