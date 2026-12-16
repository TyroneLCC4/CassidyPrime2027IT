// Activation lock is intentionally unconditional. The injectable runner is for synthetic integration tests.
import {reconcilePage} from "../lib/ticket-integrity.mjs";
import {netlifyTicketPage} from "../lib/reconcile-adapter.mjs";
export const config={schedule:"0 * * * *"};
export async function runReconciliation({tickets,clients,audit,checkpoint}){return reconcilePage({tickets,clients,audit,checkpoint,listPage:netlifyTicketPage(tickets)});}
export default async()=>new Response("Candidate reconciliation disabled",{status:503});
