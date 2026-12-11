# Cassidy Prime IT — Security Issues Register

## Scope

This register documents security concerns identified during the repository audit. It does not represent exploitation or proof of compromise.

## Risk Summary

| ID | Risk | Severity | Status | Required Action |
|---|---|---|---|---|
| SEC-001 | Shared engineer password instead of individual identities | High | Open | Approve individual identity and MFA roadmap |
| SEC-002 | No MFA for engineer login | High | Open | Add MFA before high-privilege client data expansion |
| SEC-003 | No password reset or account lifecycle | High | Open | Define individual account provisioning and recovery |
| SEC-004 | No role-based access control | High | Open | Implement approved role matrix in a later phase |
| SEC-005 | No CSRF protection | Medium | Open | Add CSRF tokens or same-origin security controls and origin validation |
| SEC-006 | Session token has no server-side revocation | Medium | Open | Add revocable server-side session records or a future auth provider |
| SEC-007 | Public ticket lookup uses ticket ID plus email | High | Open | Add stronger client authentication or approved short-lived lookup verification |
| SEC-008 | Connection-based rate limits | Medium | Open | Review proxy headers and add stronger abuse controls |
| SEC-009 | No formal API schema/request-size validation | Medium | Open | Add strict schemas and limits |
| SEC-010 | No formal CSP or Permissions-Policy | Medium | Open | Add and test security policies without breaking Netlify/GitHub/Google Fonts/WhatsApp |
| SEC-011 | Audit log contains personal and operational data | Medium | Open | Define retention, access and export policy |
| SEC-012 | No documented Blob backup/export/restore procedure | High | Open | Approve backup, retention and restore process |
| SEC-013 | No formal POPIA privacy and deletion procedure | High | Open | Obtain legal/business-owner review |
| SEC-014 | No automated dependency/security CI | Medium | Open | Add approved CI dependency and secret scanning |
| SEC-015 | No formal test suite | High | Open | Add test plan and automated coverage in later phases |
| SEC-016 | Demo data presented beside live-looking metrics | Low/Trust | Open | Clearly mark or remove demo content |

## Positive Controls Already Present

- Netlify environment variables and `.env` files are not committed
- Admin session cookie is HttpOnly
- Session cookie is Secure
- Session cookie is SameSite=Strict
- Ticket, tracking and response endpoints are rate-limited
- Ticket input values are clipped
- Public API responses exclude internal timeline entries and private fields
- Public notes are separated from internal notes in ticket updates
- Status and priority values are validated
- Simple honeypot protection exists on ticket submission
- HSTS and basic Netlify security headers are active
- `npm audit --omit=dev` reported no known vulnerabilities in the installed dependency set at audit time

## Detailed Assessment

### Authentication and Authorization

- `ADMIN_EMAIL` and `ADMIN_PASSWORD` implement the current single-password engineer model.
- Every valid engineer receives the same session-level access.
- There is no administrator/engineer/dispatcher separation.
- Session verification relies on HMAC integrity and an expiry time but not a revocable session store.
- MFA and password reset are not implemented.

### Data Exposure

- Ticket tracking depends on possession of both ticket ID and email.
- Public ticket response output is filtered, but the method relies on the backend implementation being maintained carefully.
- Client summaries, ticket records and audit entries are stored as JSON in Netlify Blobs.
- No formal retention or deletion policy is documented.

### API and Application Security

- State-changing requests do not currently include CSRF tokens.
- Strict JSON object validation is absent.
- User strings are trimmed and clipped but application-level authorization for every object should be tested in later phases.
- The logout handler does not itself verify a session before expiring the cookie.
- Login limits are counter-based and connection-related.

### Configuration

- Existing security headers are present.
- No CSP or Permissions-Policy is currently configured.
- API responses set `no-store`.
- Static page caching is controlled by Netlify Edge defaults.
- No redirects or canonical-domain policy is defined in `netlify.toml`.

## Security Constraints for Phase 0

No authentication, API, storage, header, environment-variable or function change is made in this phase.

Future implementation must:

- Preserve the existing API paths until an approved compatibility migration exists
- Avoid exposing secrets in Deploy Previews or logs
- Keep production Blob stores isolated from test data
- Use least privilege for future database and RMM integrations
- Require explicit approval for any client authentication migration
