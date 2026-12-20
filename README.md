# Arvista Web

**ARVISTANOVA PRIVATE LIMITED · Arvista Web Studio**

An independent agency website and private client portal. The original studio landing page and quote intake are retained, including its fixed-scope USD offer. A client portal and administrator workspace have been added.

## What works

- Public agency website and enquiry form; leads saved to the private database.
- Invite-only client onboarding; each invite is single-use and expires after 24 hours.
- Email/password login, secure server-side sessions, logout.
- Administrator workspace for enquiries, client invitations, project creation and stage/update publishing.
- Clients see only their assigned projects, current stage and progress updates.
- Persistent SQLite database with schema created automatically.

No real accounts, passwords, invite tokens, customer data or database are included in this repository. No payment checkout, OAuth, email delivery, self-service password reset or MFA is implemented yet.

## Local setup

Requires Node.js **22.13+** (Node 24 LTS recommended) with its built-in SQLite module. There are no package dependencies.

```sh
npm test
# Set a password without typing it in the shell command or saving it to history:
read -r -s -p "New admin password (12+ characters): " ADMIN_PASSWORD
echo
printf '%s' "$ADMIN_PASSWORD" | npm run create-admin -- admin@your-company.example
unset ADMIN_PASSWORD
npm start
```

Visit `http://localhost:3000`. Click **Client portal** and sign in with the admin account you just created. The default database is `data/arvista.sqlite`. Never commit that file or its backups.

To invite a client: sign in as admin → Clients → Invite client → generate an invitation → share it privately. The client opens it, chooses their own password and can sign in. Create their first project from the Projects tab. Add project updates and change the phase as work progresses. Enquiries submitted on the public website appear in the Enquiries tab.

## Independent hosting

This version is a Node server, not a Cloudflare Worker. It uses a local SQLite file rather than the previous D1 database. The previous site's live D1 data is **not migrated**. Keep the previous deployment running until you have exported/migrated any real enquiries.

Deploy as a **single Node service with persistent private disk**; an ephemeral or static-only host is insufficient. Set:

- `NODE_ENV=production`
- `APP_ORIGIN=https://your-actual-domain.example` (exact origin without slash)
- `DB_PATH=/persistent-private-disk/arvista.sqlite`
- `PORT` to the host's service port.

Use the hosting provider's HTTPS reverse proxy. Configure upstream rate limiting and backups; forwarded IP headers are deliberately not trusted by the app. Create the first admin on that server using the CLI and its persistent database. Do not reuse test credentials. Confirm the deployed portal uses secure cookies.

Docker is optional; use a persistent volume mounted at `/data`, with `DB_PATH=/data/arvista.sqlite`. The container does not create a default administrator.

## Source map

| File | Responsibility |
| --- | --- |
| `public/index.html` | Existing public agency site, enquiry form, portal link |
| `public/portal.html` | Portal shell |
| `public/portal.css` | Responsive client/admin styling |
| `public/portal.js` | Login, invitation, client and admin views |
| `src/server.mjs` | HTTP endpoints, CSRF checks, role and project authorization |
| `src/auth.mjs` | Password hashing, opaque tokens and session cookie logic |
| `src/database.mjs` | SQLite schema and transaction support |
| `scripts/create-admin.mjs` | Initial administrator provisioning |
| `test/auth.test.mjs` | Automated API and authorization integration tests |
| `docs/AUTHENTICATION.md` | Components, request flow and token lifecycle |

## Verification and remaining work

Automated API tests cover login, password hashing, invite activation/reuse, hashed session tokens, CSRF rejection, role checks, project isolation, project updates, session expiry, logout and HTTPS enforcement. They are available via `npm test`.

The generated visual portal concept carries over the existing cream and forest-green visual identity. The connected browser was unavailable, the cloud browser could not reach the local server, and the local Chromium executable was incomplete. Full browser screenshots, visual fidelity, keyboard interaction and deployment validation remain unverified. Before admitting real clients, complete live-browser QA and a security review, add recovery/MFA, a privacy notice and operational monitoring/backups. Automatic invitation email is not configured; the admin must share a link privately.

## Animated studio website

The [published Version 8 website](https://arvista-web-studio.navycat2.chatgpt.site/) lives in [studio/](studio/). Run `cd studio && node build.mjs` for the Cloudflare Worker build. Its D1 storage is separate from the Node portal at the repository root. The original host-specific project ID is excluded.
