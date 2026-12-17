# Phase 10D — candidate AI and payment readiness

Phase 10B and 10C release gates remain outstanding. No paid calls or live checkout authorized. AI must remain the first support entry with human escalation and self-help fallback.

Candidate changes: explicit approved model and input/output rate configuration (no guessed default); independent production AI source lock; maximum initial monthly 1000 requests, daily 100, estimated USD20 reservation cap; idempotent allowance release and provider usage recording. Estimates are not an invoice or guaranteed provider spending ceiling. Provider project limits and actual billing verification still required. Review current standard API pricing and exact accessible model before activation: https://platform.openai.com/pricing/ . Configuration rates are integer micro-USD per million tokens, not dollars; e.g. USD1 per million = 1000000. Price review date records an approval reference, not proof of pricing.

Existing payment routes are sandbox-only and cannot be activated on production. New offline live-notification preflight validates signature, merchant, exact expected ZAR amount, order identity, live state and reference consistency. It cannot verify source IP or contact PayFast. Before activation implement live checkout, trusted source validation, live server validation at https://www.payfast.co.za/eng/query/validate, atomic settlement and reconciliation, including duplicate callbacks, pending order recovery, refunds/disputes and independent statement comparison. Reference: https://developers.payfast.co.za/docs/itn-instant-transaction-notification/ . Do not trust browser return URL as payment proof.

No production API unlock, merchant onboarding, model selection, credential generation or deployment. CI pending. 
