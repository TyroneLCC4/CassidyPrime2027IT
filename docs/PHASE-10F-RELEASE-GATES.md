# Cassidy Prime IT — consolidated release gate register
Status date 2026-12-18. Candidate tested: 29fa65cd0f65814fb6fc1d58c3d557093ede48c4. CI https://github.com/TyroneLCC4/CassidyPrime2027IT/actions/runs/50148207574 . Automated acceptance passed; production NO-GO.
All gates below need documented evidence and an accountable owner before they can be marked passed. An approval of preparation is not a substitute for facts, security verification, or authorization to deploy. No credentials or customer records in this repository or chat.

| Gate | Status | Evidence / decision needed |
|---|---|---|
| A: candidate source and regression | PASS synthetic | 56/56 tests; 9/9 browser configurations; 16/16 axe scans without detected violations; zero audit findings in run 58 |
| B: individual staff auth and recovery | OPEN hosted | Two independent trusted custodians, signed manifest and fingerprints, verified key custody, real SDK/store isolation and controlled provisioning/recovery rehearsal |
| C: business data preservation | OPEN hosted | Authorized read-only capture, verified quiescence of all writers, encrypted offsite backup and restore into empty isolated storage; actual record hashes, legacy compatibility and measured RPO/RTO |
| D: AI-first support | OPEN live | Owner-approved model/rates/budget, provider limits, data processing approval, bounded real-provider test, escalation and allowance reconciliation; AI-first customer journey is required, not a substitute static FAQ |
| D: PayFast and reconciliation | OPEN live | Verified merchant credentials in secure environment, trusted IP behavior, actual ITN signature/source/server validation and atomic state; independent statement match; duplicates, pending recovery and refunds/disputes reviewed |
| E: legal and commercial facts | OPEN | Registered supplier name/number/address/contact, VAT status, accountant/legal review, final payable pricing including VAT if applicable, signed service/package terms, expiry/cancellation/refund rules and privacy/PAIA obligations |
| F: hosted candidate identity | OPEN | Existing production site's ready previews seen were older design branch; approve isolated non-production candidate arrangement. Record exact SHA, Netlify deploy ID, environment and store identity; no production secrets or real customer data |
| F: hosted workflows | OPEN | Global API lock intentionally returns 503; do not remove for a generic preview. Separate reviewed synthetic-only integration harness or isolated hosted test design must establish real transport and storage behavior; no production writes or payment/AI calls |
| F: accessibility manual | OPEN | Contrast on gradient hero/project, input placeholders, decorative icons, star selection and account fields (axe incomplete); keyboard/reflow/zoom, actual screen reader, real iOS Safari and Android browser tests |
| F: security and performance | OPEN | Hosted headers, CSP compatibility for inline scripts/styles and provider assets, HTTPS, cache and indexing; Node 24 runtime parity vs Node 22 CI; real device/network performance, not local timing |
| G: release authorizations | LOCKED | Explicit owner sign-off of all gates, exact release revision and rollback approver, maintenance window, accepted risks, production activation/DNS decisions |
| H: monitoring | PLANNED | Named operational owner, approved existing monitoring access, alerts/escalation and baseline; no new paid service |

## Next allowed action
Prepare a cost-neutral isolated hosted acceptance design on the existing authorized infrastructure; do not create a project, deploy, change environment, bypass access control or enable provider calls until the owner approves the specific plan. If isolation cannot be demonstrated under existing plan, stop rather than borrow production credentials or records. A locked preview can validate static files, headers, noindex and 503 behavior only. A separate synthetic integration stage must use its own isolated storage identity and explicit synthetic request policy. Never disable source guards merely to make a preview pass. Owner must supply confirmed legal and tax facts separately; do not invent them.
