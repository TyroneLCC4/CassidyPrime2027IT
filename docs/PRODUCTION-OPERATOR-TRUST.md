# Production operator trust preparation (not activation)

The owner-approved origin is https://www.cassidyprimeit.co.za. The production site ID must be independently confirmed against Netlify before use. Two independent authorized custodians must each generate an Ed25519 key pair on their own trusted device, keep the private key offline and supply only the public SPKI PEM and a distinct approver ID. Never upload private keys to GitHub, Netlify or chat. No actual custodians or keys are designated by this candidate.

Create a local JSON manifest with version 1, siteId, origin and approvers (array of objects containing id and publicKey). The publicKey value is the complete public PEM including its delimiters. Run:

    node scripts/inspect-production-trust.mjs manifest.json independently-confirmed-site-id

The output contains public fingerprints only, and executionAuthorized:false. Compare each fingerprint directly with its custodian using an independent channel. The manifest is not an authorization request and validation does not establish custody, identity, or approval. Store the reviewed manifest separately from incoming signed requests. Do not commit production configuration until explicitly authorized.

The production execution entry point remains unconditionally disabled. A separate approved integration, durable encrypted receipt key custody, real hosted storage rehearsal, independent review and activation decision are required. No DNS, deployment, production storage or credentials are changed by this procedure.
