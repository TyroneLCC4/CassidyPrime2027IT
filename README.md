# Cassidy Prime Tech: Netlify project

Static site + Netlify Function (`netlify/functions/api.mjs`) + Netlify Blobs storage. No external database.

## Deploy (Git or CLI; drag-and-drop does not install the function dependency)
1. Push this folder to GitHub, then Netlify > Add new site > Import from Git (publish dir `public`, functions `netlify/functions`; both are set in netlify.toml).
   Or: `npm i -g netlify-cli && netlify deploy --prod`
2. Site settings > Environment variables, add:
   - `ADMIN_EMAIL`: comma-separated engineer emails allowed to sign in
   - `ADMIN_PASSWORD`: 10+ characters, strong and unique
   - `SESSION_SECRET`: 32+ random characters (e.g. `openssl rand -hex 32`)
3. Redeploy. Open `/admin.html` to sign in.

## Pages
- `/` marketing site, `/portal.html` clients log and track tickets, `/admin.html` engineers (queue, CRM, audit log)

## Ticket statuses
new, in_progress, resolved (client confirms or reopens), reopened (re-dispatched), closed (CSAT confirmed + printable verification certificate)

## Notes
- Clients look up a ticket with ticket ID + the email used. Admin sessions are signed HttpOnly cookies (8h). Logins are rate-limited.
- Local dev: `npm i && netlify dev` (needs the three env vars in a `.env` file).
- Change the old preview passcode from the Firebase prototype if it was ever used anywhere.
