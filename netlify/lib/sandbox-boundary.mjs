export function sandboxRequest(req,context){return context==="branch-deploy"&&new URL(req.url).origin==="https://payment-testing--cassidyprimeit-sandbox.netlify.app"}
export function legacyStaffAllowed(me){return !!(me&&me.role==="admin"&&!me.mustChange&&me.mfaEnabled)}
