# Cassidy Prime IT — company AI accounts and commercial ledger
Development only. No production publication, changes to DNS, actual payment collection, provider billing changes or commercial terms approval.

## Company access
- Feature flags `AI_METERING_ENABLED=true` and `AI_COMMERCIAL_ENABLED=true` are both required in an isolated preview context. Default disabled.
- `AI_COMMERCIAL_ADMIN_EMAILS`: comma-separated subset of authenticated engineer emails authorised for financial administration. No default. This adds permission to new endpoints only and does not change existing engineer authentication.
- Create company; select a technical pilot monthly allowance (standalone, Essential, Professional, Managed). Every individual credential shares the same company pool; no new per-member allowance. Credentials are admin-provisioned high-entropy bearer secrets, hashed at rest, 90-day expiry and revocable. No self-registration or email verification; securely distribute individually. A billing contact may request additional credits and see their company's order ledger; support users see the shared allowance only. Suspending a company blocks new access. Already admitted in-flight requests may finish. Renew credentials manually.
- New data is isolated in the AI meter namespace, not ticket/client/audit stores. Record labels only; no production customer data in preview. Registry capacity is bounded for the pilot.
- Monthly baseline and top-ups expire at UTC month-end; no automatic renewal, transfer, carry-over, or contract commitments.

## Order workflow and payment preparation
1. A billing contact requests a number of credits.
2. The designated commercial administrator enters an individually agreed ZAR amount in cents and quantity. No public pricing is set.
3. Customer may review the quote record. This is not a legally compliant tax invoice or payment link.
4. Once receipt and amount have been independently verified outside the site, the administrator records a unique payment reference and confirms. Only a quoted order can be confirmed; CAS ensures one confirmation and one credit grant, and duplicate references are blocked across periods. No direct customer payment confirmation or credit mutation allowed.
5. Pending requests may be cancelled. Confirmed orders are immutable in this pilot; refunds, reversals, corrections, chargebacks and VAT treatment require separate workflows.
6. No real checkout, gateway calls, payment details, bank details, automatic invoices or recurring subscription collection. Gateway selection, merchant setup, signature verification, server-side amount/currency verification, webhook replay protection, chargeback handling and approved commercial/legal terms are explicit future gates. No third-party scripts are added.
7. Receipt and cost reconciliation: admin enters verified monthly ZAR cost and reference once. Reports show confirmed credit receipts minus manually recorded AI cost, not net profit, comprehensive revenue, VAT liability or financial statements. Token-based provider estimates (when usage is returned) are separate from reserved estimates; neither is an invoice.

## QA
Run `node --test tests/*.test.mjs` with in-memory stores and clearly synthetic provider fixtures. Tests cover company isolation, support vs billing roles, shared quota, admin allowlist, duplicate confirmation, authorisation, suspension, revocation, cost reconciliation and previous triage limits. Confirm actual distributed Blobs CAS, full browser/device accessibility, account separation, preview isolation, secure credential distribution, existing ticket/CSAT/workbench regression and OpenAI authentication/billing before production. Provider 401 invalid_issuer remains unresolved. Real gateway integration is not implemented. Do not test with production data.
