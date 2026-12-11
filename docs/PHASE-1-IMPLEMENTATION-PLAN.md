# Cassidy Prime IT — Phase 1 Implementation Plan

Status: Preparation only. Not approved for implementation or deployment.

## Objective

Improve the static marketing website's hierarchy, navigation, brand consistency, mobile experience and SEO while preserving all existing ticket, WhatsApp, Netlify Function and Netlify Blobs functionality.

No application code is changed by this plan document. Phase 1 implementation requires separate owner approval.

## Approved Commercial Direction

The implementation plan must respect the following owner direction:

- Public brand: Cassidy Prime IT
- Target market: SMEs
- Operating model: Hybrid remote and onsite support
- Investment: Controlled
- Existing R3,499 SME Business Care package is to be replaced
- Public prices are to be displayed excluding VAT
- Replacement package names: Essential IT, Professional IT and Managed IT

No package prices, user/device allowances, support hours, response targets, exclusions or contractual terms may be added until they are approved.

## Exact Files Likely to Require Changes

| File | Proposed Phase 1 Change | Constraints |
|---|---|---|
| `public/index.html` | Homepage hierarchy, navigation, brand copy, messaging, package presentation, SEO metadata and structured data | Preserve embedded static structure; do not remove or alter live ticket/API/WhatsApp JavaScript without review |
| `public/style.css` | Responsive portal/workbench/navigation styles and shared components | Preserve existing portal/admin styles and visual identity |
| `public/portal.html` | Cassidy Prime IT display-name consistency in titles and headers | Preserve `/portal.html`, ticket form, tracking and CSAT behavior |
| `public/admin.html` | Cassidy Prime IT display-name consistency in workbench titles and headers | Preserve authentication UI and all API calls |
| `public/app.js` | Shared browser behavior only if a mobile menu or reusable component requires it | Preserve API helper and DOM helper behavior |
| `public/logo.png` | Replace only if an approved Cassidy Prime IT asset is supplied | Do not redesign or invent a new mark in Phase 1 |
| `public/robots.txt` | Update sitemap domain and ensure portal/admin paths remain disallowed | Preserve crawler protection for private application pages |
| `public/sitemap.xml` | Replace old domain with canonical production domain and list approved public pages | Do not add portal or admin pages |
| `netlify.toml` | Add approved canonical-domain redirect/header configuration if confirmed as necessary | Do not change publish directory, function directory or `/api/*` routing |
| `README.md` | Replace project-name inconsistencies and setup terminology | Preserve environment and deployment instructions |
| `docs/*.md` | Maintain governance, commercial and readiness records | Documentation changes only before implementation approval |

Application code is not to be edited before the owner approves this plan.

## Proposed Homepage Structure

A later implementation should move from mixed demo/commercial content to a clear SME conversion hierarchy:

1. Header
   - Cassidy Prime IT brand
   - Accessible desktop/mobile navigation
   - Primary “Log a ticket” action
   - Secondary WhatsApp or quote action

2. Hero
   - Clear managed IT value proposition for SMEs
   - Hybrid remote and onsite support positioning
   - Approved response or service language only
   - Primary actions: log a ticket and discuss support

3. Trust and reassurance strip
   - Verified service scope only
   - No invented customer, certification, statistic or compliance claims

4. Core service overview
   - Managed IT support
   - Microsoft 365 and cloud
   - Network and cybersecurity
   - Projects and upgrades

5. Managed IT packages
   - Essential IT
   - Professional IT
   - Managed IT
   - Publish scope and prices only after commercial approval
   - Public prices display as excluding VAT
   - Do not include R3,499 SME Business Care wording

6. AI support triage
   - Retain existing static triage interaction if approved
   - Clearly describe it as first-line guidance, not destructive automation
   - Preserve existing anti-destructive copy and human escalation route

7. Hybrid support model
   - Explain remote and onsite support at a high level
   - Avoid unsupported response, availability or coverage commitments

8. Project and quote request
   - Preserve existing quote selector and WhatsApp handoff
   - Remove or relabel any estimate that lacks commercial approval

9. Ticket tracking entry point
   - Preserve `/portal.html#track` and `/portal.html#log` links

10. Final conversion section
   - Ticket submission or WhatsApp contact
   - Approved contact details only

11. Footer
   - Confirmed public brand and legal entity name
   - Approved contact details
   - Privacy, terms and accessibility pages if approved/available

### Content to Remove or Relabel

Before implementation, the following existing homepage content requires owner decision:

- 99.4% SLA target claim
- Under-eight-minute triage claim
- No-fix/no-fee claim
- Certified engineer claim
- POPIA compliance-ready claim
- Unverified package and response commitments
- “Live” ticket data that is identified as sample/demo data
- Workbench ticket and performance samples
- Customer names and example incident details
- “Most popular” and “Best value” labels
- Any R3,499 SME Business Care package copy

## Brand Changes

Approved public brand:

- Cassidy Prime IT

Required preparation:

- Replace “Cassidy Prime Tech” in public-facing titles and headings
- Replace “Cassidy Prime Tech (Pty) Ltd” only after legal entity confirmation
- Update README and public package/title references without changing production branding prematurely
- Preserve the existing visual identity unless a supplied logo or approved rebrand asset is available
- Do not invent a legal entity name or VAT registration status
- Add a single confirmed canonical brand string in page metadata and visible headings

Brand consistency must not alter the authentication model or API identities.

## Mobile Navigation Improvements

The existing homepage hides all desktop navigation at widths below 720px but has no alternate menu.

Phase 1 should:

- Add an accessible mobile menu trigger
- Use `aria-expanded`, `aria-controls` and an accessible label
- Support keyboard navigation and Escape close behavior
- Make ticket, WhatsApp and principal page links clearly available
- Keep the header sticky without obscuring headings or safe areas
- Avoid links that disappear completely on mobile
- Retain desktop navigation behavior
- Test 320px, 375px, 768px, 1024px and 1440px widths
- Verify no horizontal overflow
- Verify focus visibility and touch target sizing

## SEO and Domain Corrections

### Domain

The live production hostname is `www.cassidyprimeit.co.za`. The repository currently uses `cassidyprime.co.za` in discovery files.

Before implementation:

- Confirm canonical domain: `www.cassidyprimeit.co.za`
- Confirm redirect behavior for the non-www or old domains
- Add a canonical link to public pages
- Use HTTPS URLs consistently
- Coordinate redirect testing with Netlify and DNS owners
- DNS changes require explicit owner approval before implementation
- Netlify redirect changes require explicit owner approval before implementation
- No redirect or DNS change may be made as part of a documentation-only update

No DNS or Netlify redirect change is part of documentation preparation.

### Sitemap

Update `public/sitemap.xml` to:

- Use the confirmed canonical homepage URL
- Include only approved public service or contact pages
- Exclude `/portal.html` and `/admin.html`
- Add `lastmod` only where accurate
- Validate XML syntax

### Robots

Update `public/robots.txt` to:

- Use the canonical sitemap URL
- Continue disallowing `/admin.html`
- Continue disallowing or noindexing `/portal.html` where appropriate
- Avoid disallowing public marketing/service pages

### Homepage Metadata

Add or update:

- Title
- Meta description
- Canonical URL
- Open Graph title, description and URL
- Twitter card metadata if the company has a configured image/handle
- Language declaration
- Structured `LocalBusiness` or `ProfessionalService` schema only after legal, address and contact approval
- Service/FAQ schema only when the visible page content supports it

Do not add unsupported aggregate ratings, reviews, address, certifications or service-area claims.

## Existing Functionality That Must Be Preserved

The following existing behavior must remain operational:

- `/` static homepage rendering
- `/portal.html` ticket submission and tracking tabs
- `/admin.html` engineer workbench
- `/api/tickets`
- `/api/track`
- `/api/respond`
- `/api/admin/login`
- `/api/admin/logout`
- `/api/admin/me`
- `/api/admin/tickets`
- `/api/admin/tickets/{ticketId}`
- `/api/admin/clients`
- `/api/admin/audit`
- All existing Netlify Blob ticket, client, audit and rate-limit stores
- Ticket ID format and public/engineer status lifecycle
- Existing resolution confirmation and reopening workflow
- CSAT and printable verification certificate behavior
- WhatsApp links and preformatted quote handoff
- Existing environment variable names
- Netlify publish and function directories
- Existing security headers unless an approved security review supersedes them

No API path or authentication change is authorized for Phase 1.

## Files Not to Modify in Phase 1 Without Separate Authorization

- `netlify/functions/api.mjs`
- `package.json`
- `package-lock.json`
- `.gitignore`
- Netlify environment variables
- Netlify Blob records
- Authentication UI or session logic
- API routes or response contracts
- Any data-migration script

## Testing Plan

### Repository and Build Testing

- Confirm working branch and clean feature baseline
- Run `npm install`/`npm ci` if dependencies are used
- Run the existing Netlify build process or static validation
- Confirm `public` is published and Functions remain connected
- Confirm no secret or environment value is added to source control
- Confirm no application code or configuration change occurs outside the separately approved Phase 1 scope

### Homepage Testing

- Desktop navigation
- Mobile navigation
- Hero and package copy
- Brand text and legal entity text
- WhatsApp links
- Quote selector and quantity behavior
- AI triage interactions
- Sample/demo content relabelling or removal
- Forms and loading/error states
- Sticky header and safe-area behavior

### Ticket Portal Testing

- Log ticket with approved test data
- Track the created ticket by ID and email
- Confirm resolved-ticket action flow
- Reopen resolved ticket
- Submit CSAT
- Print/save the verification certificate
- Confirm private timeline entries remain private

### Engineer Workbench Testing

- Engineer login/logout
- Ticket queue and status updates
- Priority and assignee changes
- Billable-hour entry
- Public/internal notes
- Client CRM summary
- Audit log

Use isolated test data or a test Blob context. Do not access or modify production customer data for Phase 1 testing.
All Phase 1 testing must use synthetic data and test accounts only. Production ticket records, client records and audit records must never be used for testing or demonstrations.

### Cross-Browser and Mobile Testing

- Chrome desktop/mobile
- Firefox or Safari where available
- Keyboard-only navigation
- 320px and 375px mobile widths
- Tablet and desktop widths
- High zoom and reduced-motion states
- Light and dark color-scheme behavior
- Visual regression comparison against an approved screenshot baseline
- Browser acceptance sign-off for desktop, tablet and mobile viewports

### Accessibility Testing

- Semantic heading order
- Link and button names
- Form labels and error messages
- Focus order and focus visibility
- Mobile menu state announcements
- Live-region behavior
- Color contrast
- HTML validation
- Automated Axe or equivalent scan if approved

### SEO Testing

- Canonical URL
- robots.txt
- sitemap XML
- No unintended noindex tags on public pages
- `/admin.html` and `/portal.html` remain noindex
- Portal/admin noindex remains where appropriate
- Open Graph metadata
- Structured data validation
- Public structured data appears only on approved public pages and reflects approved visible facts
- Old-domain and www redirect behavior

### Security Testing

- Existing security headers remain present
- Complete a CSP impact assessment before adding any font, script or integration
- No CSP change is introduced without testing
- No secrets or credentials appear in HTML or JavaScript
- No API paths or authentication methods change
- No new third-party script or tracking pixel increases attack surface
- No third-party tracking script or pixel is introduced without explicit owner approval
- Dependency audit is run

## Netlify Deploy Preview Procedure

1. Confirm Deploy Previews are enabled in the Netlify site dashboard.
2. Create a separate feature branch or pull request from `website-enhancements`.
3. Do not select production variables or production Blobs for the preview unless separately approved.
4. Open the generated Netlify Deploy Preview URL.
5. Verify static pages, headers and API routing.
6. Test mobile navigation and all homepage interactions.
7. Use isolated test ticket data only.
8. Compare the preview against a screenshot or visual acceptance checklist.
9. Record browser, viewport and accessibility findings.
10. Fix defects on the feature branch only.
11. Re-run QA after corrections.
12. Obtain owner approval for merge to `main`.
13. Do not merge or publish until owner approval.

If Deploy Previews are not enabled in the dashboard, the repository remains ready but Preview verification cannot be completed until the site owner enables it.

## Rollback Procedure

- Keep `main` unchanged until both technical and commercial publication approval gates are satisfied
- Use a reviewed pull request and a single feature commit sequence
- Record the deployed commit and Netlify deploy ID before merging
- Preserve the last known good Netlify deploy
- Identify a named rollback approver and explicit rollback triggers before deployment
- Explicit rollback approval is required to restore or publish the last known good deploy after defects
- If rollback is approved, verify `/`, `/portal.html`, `/admin.html`, `/api/*` and the canonical domain
- Do not delete or overwrite existing Blob records
- Document the rollback reason, affected routes, restored commit/deploy, verification and owner approval
- Do not merge or deploy as part of documentation-only work

## Estimated Complexity

| Workstream | Complexity | Main Dependency |
|---|---|---|
| Brand copy correction | Low to medium | Confirmed public brand and legal entity |
| Mobile navigation | Medium | Approved design and accessibility testing |
| Homepage hierarchy | Medium | Approved owner copy and content inventory |
| Package presentation | Medium | Final package scope and commercial approval |
| Domain canonicalisation | Medium | DNS ownership and redirect approval |
| Sitemap/robots/metadata | Medium | Canonical domain and public page set |
| Structured data | Medium | Legal/address/contact facts |
| Preserve portal/admin behavior | Medium | No API/auth/data changes |
| Cross-browser and accessibility QA | Medium | Test environment and browser availability |
| Deploy Preview setup | Low to medium | Netlify dashboard permissions |

## Approval Gates

### Technical Implementation Approval Gate

Technical implementation may begin only after owner approval of:

- Premium Technology (Option B) visual direction and supplied brand assets
- Exact colour codes, typography and favicon/logo
- Mobile navigation and responsive browser acceptance criteria
- Canonical domain and public sitemap scope
- DNS and Netlify redirect plan
- Netlify Deploy Preview enablement and isolated testing setup
- Shared `public/style.css` impact assessment for `/portal.html` and `/admin.html`
- CSP assessment and approved third-party scripts or fonts
- Analytics, consent and tracking approach
- Privacy and terms-page implementation scope
- Visual regression and rollback criteria
- Existing functionality preservation and synthetic test procedure

### Commercial Content Publication Approval Gate

No commercial content may be published until owner approval of:

- Public homepage copy
- Cassidy Prime IT public brand and confirmed legal entity wording
- VAT-exclusive display and confirmed VAT/tax status
- Final package names and approved scope
- All public prices
- Maximum users/devices and support hours
- Remote and onsite support provisions
- Response targets and exclusions
- Additional service rates and third-party licensing responsibility
- Contract, renewal and cancellation terms
- Removal or relabelling of all demo, claim and performance content
- Public service pages and approved structured data facts

If either gate remains unresolved, the corresponding work must stop. Technical work must not be used as implicit approval of commercial publication.

## Premium Technology (Option B) Design Specification

The approved visual direction for planning is “Premium Technology (Option B).” The specification below is a design requirement, not a statement of approved brand assets or exact implementation values.

- Foundation: deep navy backgrounds with strong contrast and premium corporate structure
- Accent: royal blue highlights and refined blue gradients used selectively
- Supporting palette: white and cool grey surfaces, borders and secondary text
- Typography: sophisticated, readable type with a clear hierarchy and strong line-height control
- Layout: clean premium grids, generous whitespace and disciplined information density
- Cards: polished service, package and conversion cards with consistent spacing and borders
- Interactions: subtle, non-distracting animations and polished hover/focus states
- Calls to action: strong, consistent primary actions with clear secondary alternatives
- Section balance: balanced dark and light sections that maintain continuity across the homepage
- Accessibility: sufficient contrast, visible keyboard focus, reduced-motion support and readable mobile text
- Visual restraint: no aggressive effects, visual clutter or unsupported “future technology” claims

The following assets and values require owner approval before implementation:

- Final logo and favicon
- Exact hexadecimal colour codes
- Primary and secondary font families
- Font weights and responsive typography scale
- Gradient values and approved accent intensity
- Card radius, spacing, border and shadow system
- Approved motion, transition and reduced-motion behavior
- Legal/entity lockup and footer presentation
- Any approved brand imagery or supplied stock images

Option B must preserve the existing premium, professional IT identity while avoiding unsupported certification, performance or contractual messaging.

## Phase 1 Missing Dependencies and Implementation Risks

The following items must be resolved before application implementation:

### Commercial and Legal Dependencies

- Final public homepage copy
- Approved content and claims matrix
- Confirmed legal entity name and public footer wording
- Confirmed VAT registration status and approved tax wording
- Final Essential IT, Professional IT and Managed IT scope
- Approved prices and public “excluding VAT” presentation
- Maximum user/device allowances
- Included support hours and operating hours
- Remote and onsite support boundaries
- Response and escalation targets
- Exclusions and additional service rates
- Third-party licensing responsibility
- Contract, renewal and cancellation terms
- Approved handling of unverified existing claims and demo content

### Brand and Content Dependencies

- Supplied or approved Cassidy Prime IT logo and favicon
- Confirmation of the existing embedded logo asset's fitness for public use
- Approved exact colours and font choices
- Approved public-page inventory and route names
- Approved privacy policy and terms content
- Approved address, telephone, email and WhatsApp details
- Image ownership, licensing and approved alt-text for all supplied imagery
- Confirmed legal or public-facing service-area wording

### Domain and Analytics Dependencies

- Confirmed canonical hostname and public URL format
- Explicit owner approval for DNS changes
- Explicit owner approval for Netlify redirect changes
- Confirmation of old-domain, www and non-www redirect behavior
- Analytics platform decision, if any
- Consent and privacy requirement decision
- Explicit owner approval before any third-party tracking script or pixel is introduced

### Testing and Deployment Dependencies

- Netlify Deploy Preview dashboard enablement and permissions
- An isolated preview/testing Blob context or approved synthetic test data process
- Browser and mobile acceptance devices or browser-test coverage
- Approved visual acceptance criteria and screenshot baseline
- Automated build/test availability or an owner-approved manual QA procedure
- A known-good Netlify deploy and source commit recorded for rollback
- Explicit rollback authority and rollback approval criteria
- CSP impact assessment before any third-party font, script or integration is introduced
- A visual regression baseline and approved comparison method

### Shared Application Risks

- `public/style.css` is shared by portal/admin interfaces and may affect both portals
- Shared homepage embedded styles may conflict with `public/style.css`
- Updating brand strings can affect metadata, visible copy and footer consistency
- Changing public discovery files can affect search indexing
- Redirect or canonical changes can affect existing links and ticket routes
- Mobile navigation changes must not reduce ticket or WhatsApp conversion access
- Removing or relabelling demo content must not alter live ticket UI behavior

No implementation begins until the relevant dependencies are approved and the technical and commercial gates in this plan are separately satisfied.

Before implementation, the shared CSS and testing constraints must be treated as hard boundaries:

- `public/style.css` must not be changed unless its effects on `/portal.html` and `/admin.html` have been assessed and an approved regression test is available.
- Any shared CSS change must preserve the existing forms, tables, ticket timeline, CSAT controls and engineer workbench layout.
- All ticket and engineer testing must use synthetic data only. Production ticket records, customer records and audit records must not be accessed or modified.
- No third-party tracking scripts or pixels may be added without explicit owner approval.
- Public structured data may apply only to approved public pages and facts already shown or separately verified on those pages.
- `/admin.html` and `/portal.html` must remain `noindex`; `/portal.html` and `/admin.html` must remain excluded from the public sitemap.
- Existing API paths, Netlify Blob stores and ticket data structures remain protected and are not to be changed during Phase 1.
- Existing ticket status, CSAT, reopening, resolution certificate and engineer update behavior must remain compatible.

## Staging and Preview Content Review Checklist

Before owner approval of a Deploy Preview:

- [ ] Cassidy Prime IT public brand is consistent
- [ ] Legal entity name is used only if confirmed
- [ ] Approved Option B colours, typography and supplied assets are used
- [ ] No package price or SLA is visible without commercial approval
- [ ] No VAT claim or registration status is implied
- [ ] No certification or performance claim is published without evidence
- [ ] No unsupported customer, testimonial or statistics content appears
- [ ] Demo and sample content is clearly removed or relabelled
- [ ] Privacy and terms links/page content are approved
- [ ] Analytics and consent behavior are approved
- [ ] Image assets are licensed or owner-approved
- [ ] Canonical domain and public sitemap are correct
- [ ] `/admin.html` and `/portal.html` remain noindex
- [ ] Mobile navigation is complete and accessible
- [ ] Calls to action are consistent and functional
- [ ] Synthetic test data has been used only
- [ ] No secret or credential is visible in source or browser output
- [ ] Shared CSS has been checked against both portal interfaces
- [ ] Visual regression results have been recorded
- [ ] A rollback owner and rollback criteria have been identified
