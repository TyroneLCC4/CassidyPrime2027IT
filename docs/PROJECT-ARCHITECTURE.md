# Cassidy Prime IT — Project Architecture

## Repository and Deployment Baseline

- Repository: `TyroneLCC4/CassidyPrime2027IT`
- Production branch: `main`
- Development branch: `website-enhancements`
- Audited baseline commit: `77fe41e24d73b10c781ce6900dc957693218376a`
- Hosting: Netlify
- Backend: Netlify Functions and Netlify Blobs

The Phase 0 work is documentation-only and must remain on the development branch. No Phase 0 change alters production or application behaviour.

## Technology Stack

- Static HTML
- CSS
- Vanilla JavaScript
- Native JavaScript ES modules
- Netlify Functions in Node.js
- Netlify Blobs for JSON data
- `@netlify/blobs` as the sole application dependency
- No application framework and no database migration framework

## Folder Structure

```text
public/
  index.html          # Marketing homepage and browser-side demonstrations
  portal.html         # Public ticket submission and tracking
  admin.html          # Engineer workbench and CRM view
  app.js              # Shared browser API and DOM helpers
  style.css           # Shared portal and workbench styles
  logo.png            # Brand asset
  robots.txt          # Search crawler rules
  sitemap.xml         # Sitemap
netlify/functions/
  api.mjs             # Public and administrator API implementation
netlify.toml          # Publish directory, function directory and headers
package.json          # ESM package and Netlify Blobs dependency
package-lock.json     # Locked npm dependencies
README.md             # Existing setup and deployment notes
docs/                 # Governance and implementation documentation
```

## Existing Pages

| Route | Purpose | Status | Notes |
|---|---|---|---|
| `/` | Marketing homepage | Public | Services, prices, triage, project calculator and demonstrations |
| `/portal.html` | Client support portal | Public | Ticket submission, tracking, reopening and CSAT |
| `/admin.html` | Engineer workbench | Authenticated | Ticket queue, CRM summary and audit log |
| `/robots.txt` | Crawler rules | Public | Portal and admin paths are disallowed |
| `/sitemap.xml` | Search discovery | Public | Currently contains only the root URL |

## Existing API Paths

The function is configured for `/api/*`.

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/tickets` | Create a support ticket |
| POST | `/api/track` | Look up a ticket using ticket ID and email |
| POST | `/api/respond` | Confirm or reopen a resolved ticket |
| POST | `/api/admin/login` | Engineer login |
| POST | `/api/admin/logout` | Engineer logout |
| GET | `/api/admin/me` | Verify current administrator session |
| GET | `/api/admin/tickets` | Retrieve ticket records |
| PATCH | `/api/admin/tickets/{ticketId}` | Update ticket status, priority, assignee, hours or notes |
| GET | `/api/admin/clients` | Retrieve client summary records |
| GET | `/api/admin/audit` | Retrieve audit records |

These paths are existing public contracts and must not be changed during Phase 0 or without a separate compatibility plan.

## Ticket Data Structure

Stored ticket fields:

- `id`
- `status`
- `priority`
- `category`
- `title`
- `name`
- `email`
- `phone`
- `company`
- `location`
- `description`
- `created`
- `updated`
- `slaDue`
- `resolvedAt`
- `assignee`
- `hours`
- `reopenCount`
- `csat`
- `timeline`

Ticket statuses:

- `new`
- `in_progress`
- `resolved`
- `reopened`
- `closed`

Priority/SLA values currently encoded in code:

- P1: 30 minutes
- P2: 120 minutes
- P3: 480 minutes
- P4: 1440 minutes

These values describe existing implementation behavior and are not confirmation of approved commercial SLA commitments.

The public ticket view excludes email, phone, description and internal timeline entries. Client and engineer records are stored under separate Netlify Blobs stores.

## Netlify Configuration

- Publish directory: `public`
- Functions directory: `netlify/functions`
- API function path: `/api/*`
- Live response headers:
  - `X-Frame-Options: DENY`
  - `X-Content-Type-Options: nosniff`
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - `Strict-Transport-Security: max-age=31536000`

Deploy Previews can be produced from Git branches if enabled in the connected Netlify site settings. The repository contains no setting that disables this capability, but site-dashboard configuration could not be confirmed from source alone.

## Components and Preservation Requirements

Preserve the existing:

- Homepage HTML and brand asset
- Static-page routing
- Ticket submission and lookup behavior
- Admin login behavior
- Ticket status lifecycle
- Netlify Blob data stores and records
- API paths
- WhatsApp links
- Project quotation browser interface
- Netlify publish/functions configuration

Phase 0 does not alter any of these components.

## Domain and Branding Inconsistencies

- The live production hostname is `www.cassidyprimeit.co.za`.
- The repository sitemap uses `https://cassidyprime.co.za/`.
- The repository robots file uses `https://cassidyprime.co.za/sitemap.xml`.
- Repository and page copy currently use “Cassidy Prime Tech” and “Cassidy Prime Tech (Pty) Ltd”.
- The requested business brand is Cassidy Prime IT.
- Footer, metadata and support email values use older or mixed brand/domain variants.
- These inconsistencies are documented only and are not changed during Phase 0 because domain canonicalization and brand-owner approval are separate decisions.
