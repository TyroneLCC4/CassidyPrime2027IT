# Cassidy Prime IT — Environment Variables

This document lists existing environment variable names only. Values, credentials and secrets are intentionally omitted.

## Required/Used Variables

| Name | Used By | Purpose | Configuration Rule |
|---|---|---|---|
| `ADMIN_EMAIL` | `netlify/functions/api.mjs` | Comma-separated engineer email addresses permitted to log in | Do not change or add values during Phase 0 |
| `ADMIN_PASSWORD` | `netlify/functions/api.mjs` | Shared engineer password | Secret; do not read, copy, print or commit; minimum 10 characters required by code |
| `SESSION_SECRET` | `netlify/functions/api.mjs` | HMAC signing secret for signed admin session cookies | Secret; do not read, copy, print or commit; code requires at least 16 characters |
| `OPENAI_API_KEY` | `netlify/functions/api.mjs` | Server-side credential for the AI-first triage Responses API integration | Secret; configure in Netlify for Deploy Previews and production only when approved; never expose in browser code or source control |
| `OPENAI_MODEL` | `netlify/functions/api.mjs` | Optional model override for AI triage | Non-secret; defaults to `gpt-6.3-astra` when omitted |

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

- Configure `OPENAI_API_KEY` only in Netlify's encrypted environment-variable settings, never in Git, client-side JavaScript, or chat.
- Restrict the key to the intended project and apply provider-side usage limits/alerts where available. AI API usage is billed separately from a ChatGPT subscription.
- Set the variable for the Deploy Preview context before testing; configure the production context only when separately approved for release.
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
