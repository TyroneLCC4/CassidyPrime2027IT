# Cassidy Prime IT — Phase 0.5 Readiness and Verification Report

Report date: 2026-12-11

This report is documentation-only. It does not approve application changes, customer data access, authentication migration, Netlify changes or production deployment.

## 1. Verified Facts

### Git and Branches

- Current branch: `website-enhancements`
- Development branch tracking: `origin/website-enhancements`
- Production branch: `main`
- Production tracking: `origin/main`
- Current development commit: `77fe41e24d73b10c781ce6900dc957693218376a`
- Audited baseline commit: `77fe41e24d73b10c781ce6900dc957693218376a`
- `main` and `website-enhancements` are at the same commit
- `main` and `origin/main` are identical
- Branch divergence: 0 commits ahead / 0 commits behind
- All five Phase 0 document files exist in `docs/`
- The complete `docs/` directory is currently uncommitted
- No application source, API, environment, Netlify or customer-data files are modified

Production is unchanged. The Phase 0 documentation remains outside Git history until it is committed and approved by the repository owner.

### Phase 0 Documentation Present

- `docs/PROJECT-ARCHITECTURE.md`
- `docs/ENVIRONMENT-VARIABLES.md`
- `docs/SECURITY-REGISTER.md`
- `docs/COMMERCIAL-APPROVALS.md`
- `docs/DEPLOYMENT-AND-ROLLBACK.md`

The commercial register records the approved direction of the Cassidy Prime IT public brand, replacement of the R3,499 SME Business Care package, VAT-exclusive public pricing, and the Essential IT / Professional IT / Managed IT package structure.

### Netlify Repository Configuration

- Publish directory: `public`
- Functions directory: `netlify/functions`
- Function route: `/api/*`
- No build command is declared in `netlify.toml`
- Static pages are published directly from `public`
- `@netlify/blobs` is the only application dependency
- Existing headers include:
  - `X-Frame-Options: DENY`
  - `X-Content-Type-Options: nosniff`
  - `Referrer-Policy: strict-origin-when-cross-origin`
- Live responses also include HSTS
- Repository configuration does not disable Deploy Previews
- The live production hostname returns HTTP 200 from Netlify
- `/sitemap.xml` and `/robots.txt` return HTTP 200

### Netlify Blob Storage

The application defines the following stores:

- `tickets`
- `clients`
- `audit`
- `ratelimit`

The application uses Netlify Blob `list`, `get` and `setJSON` operations.

Existing ticket fields include:

- ID, status, priority, category and title
- Name, email, phone, company and location
- Description
- Created/updated/resolved timestamps
- SLA due time
- Assignee and hours
- Reopen count
- CSAT and timeline

## 2. Items That Could Not Be Verified

- Netlify dashboard access was not available from the repository, so Deploy Preview enablement could not be confirmed conclusively.
- The Netlify production branch setting could not be confirmed independently of the repository and prior deployment evidence. `main` is recorded as the repository production branch.
- Netlify dashboard environment values could not be viewed or changed.
- No approved Blob backup/export procedure or Netlify dashboard credentials were provided.
- No formal legal owner approval was provided for:
  - Legal entity name
  - VAT registration status or tax wording
  - Final package scope and pricing
  - Contract, cancellation and SLA terms
  - Third-party licensing responsibility
  - Onsite response and coverage commitments
- No evidence is available to verify certifications, performance statistics or client achievements.
- No Netlify data snapshot or backup was created.
- No security test environment or test records were provided.
- No commercial or technical owner has approved a customer authentication provider or database migration.

## 3. Backup Readiness

### Current State

No backup/export implementation exists in the repository. Existing source code can read and write Netlify Blobs, but no dedicated backup, checksum, manifest or restore tool is included.

### Potential Export Approach

The proposed approved approach is a privileged, one-time or scheduled export using an authenticated Netlify maintenance workflow that:

1. Accesses only the `tickets`, `clients` and `audit` stores.
2. Uses Blob `list` operations to enumerate keys.
3. Uses Blob `get` operations to retrieve each JSON record.
4. Produces a manifest containing store name, key, export timestamp and record count.
5. Writes an encrypted archive to an approved secure backup location.
6. Generates integrity hashes for verification.
7. Records export and verification activity in an approved operational log.

The `ratelimit` store should normally be excluded from customer-data restoration. It is transient operational state and can be recreated.

### Restoration Readiness

Restore should use a reviewed key-preserving procedure:

- Restore `tickets` records under their original ticket keys.
- Restore `clients` records under their original email keys.
- Restore `audit` records under their original timestamp/UUID keys.
- Do not overwrite live records based on an uncontrolled import.
- Verify ticket IDs, client key values and audit counts before and after restore.
- Stop the process if key collisions or schema mismatches are detected.
- Obtain a verified backup and explicit owner approval before restoring production data.

No customer data has been accessed or exported in this review.

### Required Permissions and Secure Storage

- Named Netlify site administrator or separately approved maintenance account
- Netlify Blobs access for the relevant site/context
- Explicit written owner approval for production data access
- Access to an encrypted, access-controlled backup repository or secure document store
- MFA on the backup operator's account
- Least-privilege credentials scoped to the export operation
- Retention period and deletion process approved under POPIA controls
- Separate test and production Blob contexts
- Audit record of export operator, purpose, timestamp and verification

## 4. Outstanding Risks

### Security Risks

- Shared engineer password remains in use.
- Engineer users have no individual identities or password recovery lifecycle.
- MFA is not implemented.
- The portal has no client authentication account model.
- Customer and engineer data isolation rules are not formalised.
- Public ticket lookup relies on ticket ID plus email.
- CSRF protection and strict API schema validation are absent.
- Session cookies are not revocable through a server-side session store.
- No Blob export, restore test or recovery exercise exists.
- POPIA privacy, retention and deletion controls are not implemented.
- No role-based access matrix exists.
- No automated security or privacy test suite exists.

### Commercial and Content Risks

- Unverified performance, engineer, security and SLA claims remain in source.
- Demo ticket, customer and workbench data can be mistaken for live evidence.
- The existing source package and R3,499 commitment remain in the public repository content and must not be treated as replaced until the application is updated.
- The public brand is Cassidy Prime IT, but source branding still uses Cassidy Prime Tech.
- The sitemap and robots file use `cassidyprime.co.za` instead of the live `www.cassidyprimeit.co.za` hostname.
- The legal entity name and VAT status remain unconfirmed.

## 5. Prioritised Security Remediation Plan

### Priority 1 — Backup and Recovery Baseline

Create an approved backup policy and test procedure before data migration or authentication changes.

Dependencies:

- Netlify Blobs permissions
- Named export operator
- Secure encrypted storage
- Owner approval
- Backup and restore runbook

Impact:

- Low direct impact if export-only tools are kept outside production request paths.
- High operational importance before later portal migration.

### Priority 2 — Individual Engineer Accounts and MFA

Replace or layer individual identities onto the existing shared engineer password model.

Dependencies:

- Authentication provider decision
- Account role matrix
- MFA support
- Password recovery process
- Session storage or revocation mechanism

Impact:

- Existing `/admin.html` login workflow must remain compatible during migration or provide an approved transition path.
- Existing environment variable names and API paths should not change until compatibility is approved.

### Priority 3 — Ticket Lookup Protection and Client Authentication

Protect ticket lookup and future client records with authenticated client accounts or an approved short-lived verification mechanism.

Dependencies:

- Email verification provider or authentication platform
- POPIA data minimisation decision
- Ticket-to-client association key
- Customer account lifecycle

Impact:

- `/portal.html` and `/api/track` behavior may require a compatibility period.
- Existing ticket ID/email lookup cannot be removed without a migration and owner-approved client communication plan.

### Priority 4 — Customer Data Isolation and Role-Based Access

Define client, engineer, manager and administrator permissions and enforce them server-side.

Dependencies:

- Approved role matrix
- Individual engineer authentication
- Client authentication
- Formal asset and contract data model

Impact:

- API endpoint authorization must be redesigned carefully.
- Existing public and admin pages may need role-aware views.

### Priority 5 — CSRF and API Validation

Add origin checks, CSRF protection, strict JSON schemas and request limits to state-changing operations.

Dependencies:

- Session/auth architecture
- Browser endpoint inventory
- API test suite
- Security header policy review

Impact:

- `/api/tickets`, `/api/respond`, `/api/admin/*` and future endpoints need tests.
- Existing browser submissions must send compatible headers or tokens.

### Priority 6 — Session Revocation

Replace or complement signed self-contained cookies with server-side or provider-managed revocable sessions.

Dependencies:

- Authentication provider decision
- Session store or database
- Logout and account disablement workflow

Impact:

- Existing eight-hour session behavior may change.
- Password and environment-variable migration require coordinated rollout.

### Priority 7 — POPIA Privacy and Retention Controls

Define collection notices, purpose limitation, access rights, retention, deletion and incident processes.

Dependencies:

- Legal review
- Data inventory
- Retention schedule
- Customer request workflow
- Backup deletion policy

Impact:

- Ticket, client and audit fields may require policy changes or redaction.
- Records needed for operational reporting cannot be deleted without an approved schedule.

## 6. Website Phase 1 Readiness

### Likely Change Files

| Area | Existing Files/Components Likely to Change | Work Required |
|---|---|---|
| Public brand consistency | `public/index.html`, `public/portal.html`, `public/admin.html`, `public/logo.png`, `README.md` | Replace Cassidy Prime Tech wording, confirm legal entity separately |
| Mobile navigation | `public/index.html`, `public/style.css` | Replace hidden desktop links with accessible mobile menu; test keyboard and focus behavior |
| Homepage messaging | `public/index.html` | Remove unverified claims and demo/confused content; apply approved SME, hybrid and controlled-investment positioning |
| Package presentation | `public/index.html` | Replace SME Business Care/R3,499 only after final Essential, Professional and Managed terms are approved |
| Service pages | `public/index.html`, potentially new files under `public/` | Create or improve dedicated service content if included in approved scope |
| Domain canonicalisation | `public/index.html`, `netlify.toml`, `public/sitemap.xml`, `public/robots.txt` | Add canonical URLs and approved www/non-www redirect policy |
| Sitemap | `public/sitemap.xml` | Change to `www.cassidyprimeit.co.za` and include approved public pages only |
| Robots | `public/robots.txt` | Update sitemap hostname and retain protection for `/admin.html` and `/portal.html` |
| SEO metadata | `public/index.html`, `public/portal.html`, `public/admin.html` | Titles, descriptions, canonical tags, Open Graph, structured data and local SEO |
| Shared styling | `public/style.css`, embedded styles in `public/index.html` | Introduce maintainable responsive rules without changing framework |
| Shared browser behavior | `public/app.js` | Only if navigation, forms or SEO-related components require reusable behavior |
| Netlify deployment | `netlify.toml` | Add only owner-approved redirects or headers; no configuration change in the readiness phase |

### Components Requiring Commercial Approval Before Copy Changes

- Essential IT, Professional IT and Managed IT names and scope
- Monthly prices
- VAT-exclusive display wording
- User/device allowances
- Support hours
- Remote and onsite provisions
- Response targets
- Exclusions and additional rates
- Legal entity name
- VAT/tax wording
- Any certification or result claims

## 7. Recommended Phase 1 Implementation Tasks

After explicit owner approval:

1. Commit and push the approved Phase 0 documentation set to `website-enhancements`.
2. Confirm Netlify Deploy Preview settings in the dashboard.
3. Prepare a deploy preview with no production data access.
4. Create consistent Cassidy Prime IT public branding without changing the legal entity name prematurely.
5. Add an accessible mobile navigation experience.
6. Rewrite homepage hierarchy and remove unverified or demo data.
7. Replace the retired SME Business Care package only after approved scope and pricing are available.
8. Correct canonical domain, sitemap and robots references.
9. Add Open Graph, local/service structured data and approved metadata.
10. Improve responsive layouts and add dedicated service sections/pages only if approved.
11. Preserve `/portal.html`, `/admin.html`, `/api/*`, WhatsApp links and Netlify Blobs behavior.
12. Test preview navigation, forms, mobile layouts and API endpoints.
13. Obtain owner approval before merge or production deployment.

## 8. Estimated Complexity

| Workstream | Complexity | Key Dependencies |
|---|---|---|
| Git/documentation baseline | Low | Owner decision to commit and push |
| Brand consistency copy | Low to medium | Approved legal entity and public brand usage |
| Mobile navigation | Medium | Design decision and browser testing |
| Homepage messaging | Medium | Approved commercial copy and verification evidence |
| Package presentation | Medium | Final prices, allowances, hours, targets and terms |
| Domain canonicalisation | Medium | DNS/domain ownership and canonical redirect approval |
| Sitemap/robots/SEO | Medium | Canonical domain and approved public page inventory |
| Structured data | Medium | Legal entity, address, contact and service details |
| Individual engineer authentication | High | Auth provider, role matrix and MFA rollout |
| Client authentication | High | Auth provider, customer identity and POPIA controls |
| Customer data isolation | High | Schema/data model and role-based authorization |
| Blob backup/restore | High | Netlify permissions, secure storage and approval |
| POPIA controls | High | Legal review and retention process |

## 9. Decision Gates Before Phase 1

Phase 1 is not implementation-ready until the owner approves:

- Legal entity name
- Package names, scope and prices
- Public VAT-exclusive wording and tax status
- Maximum users/devices and support hours
- Remote and onsite scope
- Response targets and exclusions
- Contract/cancellation terms
- Canonical domain and redirect approach
- Which homepage claims and demo content are retained or removed

No application implementation or deployment should proceed until these approvals are recorded.
