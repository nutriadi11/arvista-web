# Authentication architecture

The login and authorization logic is server-side, not a JavaScript-only demo.

## Components

- Browser: `public/portal.js` sends credentials and receives HTTP-only cookies. It never stores credentials or session tokens in localStorage.
- HTTP service: `src/server.mjs` parses bounded requests, requires exact same-origin on mutations, validates fields, checks the session, and enforces admin authorization.
- Authentication service: `src/auth.mjs` hashes passwords with scrypt, generates random session and invitation tokens, hashes tokens and creates cookies.
- Database: `src/database.mjs` contains users, sessions, invites, projects, project_updates, leads, and rate limits.
- Provisioning: `scripts/create-admin.mjs` creates the first administrator from a password supplied via stdin. Clients can only join through an administrator invitation.

## Request flow

```mermaid
sequenceDiagram
  participant B as Client browser
  participant S as Arvista HTTP server
  participant A as Auth module
  participant D as Private SQLite database
  B->>S: POST /api/auth/login (email + password)
  S->>D: Find account by normalized email
  S->>A: Verify scrypt password hash
  alt Valid password
    A->>D: Insert SHA-256(session token), user ID, expiry
    S-->>B: Set-Cookie arvista_session; HttpOnly; SameSite=Lax; Secure under HTTPS
    B->>S: GET /api/projects (cookie attached)
    S->>D: Match hashed session, check expiry and role
    S->>D: Select projects scoped to authenticated client
    S-->>B: Authorized project data only
  else Invalid account or password
    S-->>B: 401 generic invalid credentials
  end
```

### Client activation
1. Administrator sends `POST /api/admin/clients` with name and email.
2. Server creates inactive account and 32-byte random invitation token. Only its SHA-256 hash is persisted, with 24-hour expiry; the raw token is returned only once to the admin.
3. Admin shares the invite link privately (`/activate#token`). The fragment is not sent in the HTTP request; the activation screen removes it from browser history and sends it in a same-origin POST body when the client chooses a password.
4. Server validates the token, hashes the new password, deletes the invite and activates the account in one database transaction. Login session is generated. The same token cannot be reused.

### Passwords
- Email stored normalized; password is never written to the database or returned by an endpoint.
- `hashPassword` in `src/auth.mjs` uses asynchronous scrypt (N=65,536, r=8, p=1) with a random 16-byte salt and 32-byte output. The versioned salt/hash string is stored in the users table.
- Verification derives the candidate key and performs a timing-safe comparison. Unknown accounts perform a dummy KDF so ordinary error responses do not trivially distinguish them.
- Login attempts are limited per source and hashed email; at most four concurrent password KDF operations are allowed per process.
- Password rules: 12–128 characters at provisioning and activation. Passwords are intentionally not trimmed.

### Sessions and tokens
| Item | Generated | Stored | Lifetime |
|---|---|---|---|
| Password | Chosen by user | Salt + scrypt hash | Until account recovery/replacement |
| Session token | 32 random bytes | Raw in HttpOnly cookie, SHA-256 digest + user ID in database | 7 days, hard expiry |
| Invitation token | 32 random bytes | Raw in one-time URL fragment, SHA-256 digest + user ID in database | 24 hours or first use |

This is opaque session-token authentication, **not JWT or OAuth**. There are no refresh tokens. Login issues a new token and removes the previous cookie's matching session. Logout deletes the server-side session and clears the cookie. Expired tokens are rejected even before cleanup. The API joins user and session tables on each request; the current user's role is read from the database on each request rather than accepted from a client.

### Authorization
- Public: public pages, enquiry creation, login, invitation activation and logout.
- Authenticated: `GET /api/auth/me` and `GET /api/projects`.
- Admin-only: `/api/admin/*`.
- Client projects are physically filtered by `projects.user_id = authenticatedUser.id` in SQL. The client cannot provide a user ID to broaden the query. Admins have access to all requests and projects.

### Security boundaries
HTTPS is required when `NODE_ENV=production` and Secure cookies are enabled on HTTPS origins. An exact configured request origin is required for POST/PATCH (CSRF defense); state-changing operations never use GET. Browser-facing content uses no-store, no-referrer and CSP headers; portal uses external JS/CSS, and untrusted values become text nodes. The existing marketing page has a limited inline-script/style CSP allowance. SQLite queries bind values and private database file is never served by the HTTP server.

**Operational gaps before a production launch:** no automated email delivery or password reset, no MFA, no central per-user all-session revocation workflow, no account suspension interface, no audit-log retention policy, no multi-instance storage. Rate limits use the socket peer IP, so deployments behind a reverse proxy should apply appropriate upstream rate limiting. Invite links must be shared only to the intended client; do not include them in public logs or screenshots. Ensure stable HTTPS, database file permissions, backups, privacy notice, and security review. Do not commit credentials, database files or any real invites.
