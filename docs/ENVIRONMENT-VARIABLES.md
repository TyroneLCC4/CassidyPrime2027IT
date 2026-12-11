# Cassidy Prime IT — Environment Variables

This document lists existing environment variable names only. Values, credentials and secrets are intentionally omitted.

## Required/Used Variables

| Name | Used By | Purpose | Configuration Rule |
|---|---|---|---|
| `ADMIN_EMAIL` | `netlify/functions/api.mjs` | Comma-separated engineer email addresses permitted to log in | Do not change or add values during Phase 0 |
| `ADMIN_PASSWORD` | `netlify/functions/api.mjs` | Shared engineer password | Secret; do not read, copy, print or commit; minimum 10 characters required by code |
| `SESSION_SECRET` | `netlify/functions/api.mjs` | HMAC signing secret for signed admin session cookies | Secret; do not read, copy, print or commit; code requires at least 16 characters |

## Existing Configuration Notes

The repository documentation states that all three variables are needed for local development and deployed operation.

Recommended local file:

- `.env` for Netlify CLI development

Protected files and directories already excluded by `.gitignore`:

- `node_modules/`
- `.netlify/`
- `.env`
- `.env.*`

## Protection Rules

- Do not alter Netlify environment variables during Phase 0.
- Do not add secret values to source control or documentation.
- Do not paste secret values into tickets, issues or chat logs.
- Do not recreate or rotate secrets solely for documentation.
- Deploy Preview environment variables must be reviewed separately if access to real ticket data or production Blobs is to be granted.

## Environment Verification Checklist

Before a future deployment phase:

1. Confirm variable presence in Netlify site settings.
2. Confirm Deploy Preview behavior and scope.
3. Confirm `SESSION_SECRET` differs from the password and is cryptographically random.
4. Confirm individual production engineer accounts or a future migration plan are approved.
5. Confirm no `.env` file is tracked in Git.
6. Confirm Netlify logs do not expose secret values.
