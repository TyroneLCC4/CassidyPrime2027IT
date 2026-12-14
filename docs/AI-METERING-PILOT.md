# AI support access — development pilot
No automatic payments, subscriptions, renewals, invoices or approved commercial prices are implemented. This pilot provides manually granted bearer passes, not verified customer identities. Do not publish prices until commercial approval. Do not merge or deploy production.

## Allowances (technical pilot defaults, not contractual commitments)
- Free: five requests per network per UTC day (shared networks share the allowance; missing Netlify IP shares an unknown bucket).
- Troubleshooting pass: 15; standalone: 100; Essential IT: 150; Professional IT: 400; Managed IT: 1,000 requests. All passes expire at the next UTC calendar month, not 30 days after issue. These are editable development defaults, not included package commitments.
- Existing 15 requests per 15 minutes per network protection is enforced atomically. Global caps apply to all passes as well.
- Passes can be created only by an authenticated engineer, and redeemed via a same-origin form. Token is shown once on issuance; only its digest is stored. Browser uses Secure, HttpOnly, SameSite=Strict cookie. Treat passes like passwords; anyone holding one can use its shared allowance. Revoke by ID. No payment verification or automatic renewal.

## Preview setup (owner only)
1. Confirm isolated preview environment and Netlify Blobs. New meter namespaces are `ai-access-preview-v1` and `ai-access-production-v1`; do not use production customer data.
2. Set `AI_METERING_ENABLED=true` only in the verified preview context when ready; default off, no unmetered provider call. Set `OPENAI_API_KEY` separately when authentication and billing are fixed; never commit it. Existing 401 invalid_issuer remains unresolved.
3. Optional preview limits: `AI_MONTHLY_REQUEST_CAP=1000`, `AI_DAILY_REQUEST_CAP=100`, `AI_MONTHLY_BUDGET_CENTS=2000` (USD cents, conservative reserved estimate). Default model `gpt-6.1-terra`; changing model requires supported pricing configuration and rechecking provider availability/rates. Pricing assumptions are not provider invoice guarantees.
4. Use synthetic test accounts and records exclusively. Verify one-time pass activation, expiry, revocation, free limit and human escalation; no live calls until billing is ready. Verify ticket and admin flows independently before production.
5. Set preview flag false to disable provider calls if there is a defect. Never overwrite/delete ticket stores.

Atomic conditional writes require @netlify/blobs 11.1.7; reviewed and approved for development upgrade. Every attempted provider request reserves conservative input/output cost before submitting, even on uncertainty or provider failure. On provider failure the customer's request allowance is restored where storage permits; global reservations remain. Quotas fail closed on storage/configuration faults. Management usage reports estimate reservations, not actual charges; they include failed attempts. Global caps are a technical guardrail, not a guarantee of final OpenAI/Netlify costs. Separate provider-side limits and alerts remain necessary.

## Remaining production gates
Owner-approved commercial allowances/prices, payment and invoicing approach, privacy/data retention, verified provider authentication and billing, actual provider cost reconciliation, distributed preview concurrency verification, client/admin browser QA, existing ticket workflow regression and production approval. No change to existing ticket/auth contracts, DNS, Netlify settings, production records or main is authorized.
