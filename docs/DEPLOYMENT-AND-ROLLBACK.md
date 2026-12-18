# Cassidy Prime IT — Deployment and Rollback Procedure

## Current Netlify Setup

- Git provider: GitHub
- Production branch: `main`
- Development branch: `website-enhancements`
- Publish directory: `public`
- Functions directory: `netlify/functions`
- API routing: `/api/*`
- Blob-backed data: Tickets, clients, audit records and rate-limit records
- Build system: Static files with a Node.js Netlify Function
- Dependency: `@netlify/blobs`

The repository does not specify a build command. Netlify should publish `public` directly and install the function dependency from `package.json`.

## Deploy Preview Support

The repository setup supports Netlify Deploy Previews through its Git connection. Netlify must have Deploy Previews enabled for pull requests or the relevant branch in the Netlify site settings.

For future approved work:

1. Open a pull request from `website-enhancements` or a feature branch to `main`.
2. Use the Netlify Deploy Preview URL for review.
3. Do not grant the preview access to production ticket data unless explicitly designed and approved.
4. Run the required QA checklist before merge.
5. Require explicit owner approval before merging to `main`.

Repository configuration alone cannot confirm the Netlify dashboard settings for Deploy Previews.

## Technical Backup Procedure

Before future code changes or deployments:

1. Record the deployed commit, branch and Netlify deploy ID.
2. Export or snapshot repository branches and tags in Git.
3. Record the current Netlify configuration and environment variable names.
4. Export Netlify Blob data using an approved maintenance account if an export or backup is required.
5. Do not migrate or delete existing ticket, client or audit records.
6. Verify the backup is stored in an approved secure location.
7. Record who performed the backup and the verification time.

Phase 0 does not create or modify a production data backup. Blob data must not be treated as disposable during implementation.

## Source-Code Backup

Before future work:

```text
1. Commit all Phase 0 documentation to website-enhancements.
2. Push website-enhancements to GitHub.
3. Tag or record 77fe41e24d73b10c781ce6900dc957693218376a as the audited baseline.
4. Keep main unchanged.
```

Do not force-push `main`, delete branches or rewrite deployed history.

## Pre-Deployment Checklist

- `main` and production are unchanged until approval.
- Development branch is tested in a Deploy Preview.
- API paths remain unchanged.
- Existing ticket records remain intact.
- Authentication behavior remains unchanged unless a separately approved migration is completed.
- Environment variables remain unchanged.
- Navigation links are checked.
- Ticket submission and lookup are tested with non-production or approved test data.
- Administrator login is tested without exposing credentials.
- Mobile layouts are checked.
- Security headers are retained.
- Sitemap and robots directives are checked.
- No unapproved commercial claims were introduced.

## Rollback Procedure

### Static/Function Source Rollback

1. Identify the last known good Netlify deploy and Git commit.
2. Revert or remove the problematic merge on the development path.
3. In Netlify, pin/restore the last known good production deploy if the dashboard supports that operation.
4. Confirm the production publish directory and functions directory.
5. Confirm `/`, `/portal.html`, `/admin.html` and `/api/*` respond correctly.
6. Confirm existing environment variable names remain unchanged.
7. Confirm no Blob migration or deletion occurred.
8. Record the rollback deployment and verification outcome.

For source-based rollback, use Git to revert a deployed commit rather than recreating files from memory:

```text
git revert <problematic-commit>
```

Do not use destructive history rewrites in `main`.

### Data Rollback

- Do not roll back Netlify Blobs by deleting or replacing stores.
- Restore only through an approved Netlify Blob export/backup process.
- Verify the restoration against ticket IDs and audit entries.
- Stop work if records cannot be reconciled.

## Incident Reporting

Record:

- Time detected
- Netlify deploy ID
- Git commit
- Affected routes
- Affected ticket records, if any
- Actions taken
- Environment changes
- User or owner approval
- Follow-up owner

## Phase 0 Result

Phase 0 creates documentation only. It does not deploy, alter Netlify settings, change environment variables or modify application files.
