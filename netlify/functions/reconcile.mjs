// Scheduled candidate worker deliberately disabled until release authorization.
export const config={schedule:"0 * * * *"};
export default async()=>new Response("Candidate reconciliation disabled",{status:503});
