# PayFast sandbox and pay-as-you-use IT services
Owner-selected provider: PayFast. Development only; no live payment integration, no production merge, no bank details, no real charges, no billing changes.

## Pay-as-you-use
Visible marketing option for remote support, onsite support and projects. No approved numeric rates or automatic hourly charging. Enquiries can start with existing ticket/WhatsApp paths; no managed subscription is necessary to enquire. A designated commercial administrator can provision a pay-as-you-use company account (zero included AI requests, manual top-ups available; anonymous free pilot is separate). Billing contacts request IT service quotes, then the administrator records agreed scope and total ZAR cents. No work or payment is assumed from an enquiry. Manually independently verified receipts can move service fulfilment from awaiting scheduling to scheduled to completed; scheduling is a status, not an automatic engineer dispatch, calendar reservation or ticket change. No charge for a quote is inferred. Commercial rates, VAT/tax presentation, billing increments, travel, minimum fees, credit/refund, terms and approval of work remain owner decisions.
 
## Sandbox-only PayFast
The checkout endpoint is disabled by default and refuses production, arbitrary origins or production payment URLs. Only the known deploy-preview host pattern is accepted and matches the exact configured origin. The merchant key and ID are the standard hosted-checkout fields; the passphrase remains server-side. No customer card/bank data is handled here. The signed order amount comes from the agreed quote, never client-submitted. A successful browser return does not mark a payment paid. The ITN endpoint verifies the format, signature, merchant, COMPLETE status, exact gross amount, trusted Netlify connection IP against sandbox DNS, and validates the notification server-to-server with PayFast. Duplicate IDs are rejected or acknowledged idempotently for the same transaction. Fail closed if any check fails. A validated sandbox payment is marked sandbox_paid only; it cannot grant credits, count as real receipts or authorise service fulfilment.
 
Configure only in an isolated preview after approval:
- AI_METERING_ENABLED=true, AI_COMMERCIAL_ENABLED=true and AI_COMMERCIAL_ADMIN_EMAILS (designated existing test administrator).
- PAYFAST_SANDBOX_ENABLED=true
- PAYFAST_SANDBOX_ORIGIN=https://deploy-preview-1--cassidyprimeit.netlify.app (confirm actual preview)
- PAYFAST_SANDBOX_MERCHANT_ID, PAYFAST_SANDBOX_MERCHANT_KEY, PAYFAST_SANDBOX_PASSPHRASE from your sandbox merchant account. Never paste secrets into chat or commit them.
- PAYFAST_SANDBOX_ORIGIN must match the exact callback host; protected Netlify previews may block PayFast's external notification. Owner must approve an isolated callback solution if needed; do not weaken production security. The sandbox sender's actual trusted IP and DNS validation need end-to-end verification; fail closed if not matched.
- Use only synthetic companies/orders in this environment. Quote at least R5 for sandbox tests (technical test floor, not a public tariff). If a sandbox checkout is abandoned or pending, it remains pending for review; request a fresh synthetic quote for another test. No automatic retries/recovery.

Official PayFast references: https://developers.payfast.co.za/docs ; https://developers.payfast.co.za/docs/itn-instant-transaction-notification/

## Next approval gates
Actual sandbox checkout and webhook validation, browser accessibility and regression, provider source-IP rules, isolated preview Blob context, merchant account, approved commercial pricing and terms, tax treatment, refunds/chargebacks, invoice and settlement reconciliation, production permission, monitoring, review of the eventual separate live implementation. Existing OpenAI 401 invalid_issuer remains unresolved, no billing changes made. Synthetic tests are not live transactions. No real credit grant or service fulfilment is triggered by sandbox callback.
