# Running SkillLoop safely

## Existing site

The intended origin is [SkillLoop](https://skillloop-airice-26.courteousseed128.chatgpt.site/). This branch does not deploy, change DNS or include a database. The connected Sites account did not list this project. Its published code, schema, provider bindings, environment, OAuth eligibility and backup access remain unverified. Do not create a replacement project or upload the Vite output alone.

1. Open the original project in its owning account. Confirm the URL, editor role, audience, current version, source checkout, provider, storage bindings, secrets support and recovery options. Compare the deployed API and authentication schema with this repository. Inventory counts without exporting rows to the repository or chat.
2. Preserve the project ID, origin, audience and existing storage. Take and restore-test a provider-native snapshot before migrations. Verify IDs, password formats, photos, active requests, both confirmations and historical agreements. Pause writes for any final data transfer.
3. The current Sites deployment contract supports static assets or a Worker ES module with a fetch handler. This Express listener, native Sharp decoder, filesystem SQLite and in-process state cannot be uploaded as a static bundle or dropped directly into a Worker.
4. To retain the domain, adapt the **existing** project after inspecting its source. On Cloudflare, preserve existing D1 bindings, use reviewed additive migrations and atomic statements or batches for account creation and swap transitions. Preserve the existing picture store or migrate privately with checksums. Move rate limits, demo isolation, expiring OAuth transactions and sessions to shared server-side storage. Verify support for current password hashes, image decoding, protected secrets and outbound Google requests before selecting this path.
5. Another option, subject to provider support and approval, is a same-origin Worker forwarding requests to a private Node service over authenticated HTTPS. Keep the public Host and origin at the trusted ingress, preserve cookies, strip untrusted forwarded headers and prohibit direct public backend access. Establish private data transfer, backups and rollback first. A separate Node host alone does not confer control over the existing domain.
6. Stage on isolated data. Check sign-in, logout, uploads, two independent accounts, redirects and state after restart and redeploy. Confirm production access, data and configuration with the owner before publishing. Keep the previous source and compatible store available for rollback. Never roll back by replacing newer data with an old snapshot without reconciling writes.

## Node service

Use one Node 24 process and one persistent writable directory. Run `npm ci` with optional packages, then `npm run build`. Inject runtime settings separately from the frontend build. Start with `npm start`. Bind to loopback behind a local TLS reverse proxy or restrict the listener to a private network accessible only to the proxy.

| Variable | Production value |
| --- | --- |
| NODE_ENV | production |
| APP_ORIGIN | https://skillloop-airice-26.courteousseed128.chatgpt.site |
| HOST | 127.0.0.1 for a co-located proxy |
| PORT | 5173 or the assigned internal port |
| TRUSTED_PROXY | Exact IP of the immediate proxy, e.g. 127.0.0.1 |
| DATA_DIR | Absolute path of the private persistent volume, outside static directories |
| GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET | Both provided by the server secret manager, or both unset |

Set origin to the actual public HTTPS origin without a path or trailing slash. Terminate TLS at the trusted proxy, preserve Host, overwrite X-Forwarded-Proto with https and X-Forwarded-For with the actual client address. Redirect HTTP to HTTPS there. Limit traffic and body sizes at the edge. Do not log query strings on the callback, cookies, authorization codes, passwords, bodies or secret headers. Never expose development middleware. Serve only the production assets and API.

## Google setup and verification

1. In [Google Auth Platform](https://console.cloud.google.com/auth/overview), choose the project, configure Branding, Audience, support contact and data access for openid and email. Add the testing accounts if the application is in testing. Confirm the hosted domain is permitted and complete any required Google verification.
2. In Clients create a Web application client. Register the exact authorized redirect URI for each environment used. Prefer separate clients for local and production.

   - `http://127.0.0.1:5173/api/google/callback`
   - `https://skillloop-airice-26.courteousseed128.chatgpt.site/api/google/callback`

3. Store both values server-side. Never prefix them with VITE_, commit an environment file or share them in a message. Restart the service. Without credentials the control is disabled and email authentication remains available.
4. Test a new Google identity in a browser, complete the profile, sign out and repeat with the same account. Confirm that the same student ID and records return. Test cancellation, a conflicting password email, expired state and logout. Confirm production redirect and cookie behavior over actual TLS. Offline tests do not establish Google consent, domain approval or successful token exchange.

The server uses the [Google OpenID Connect flow](https://developers.google.com/identity/openid-connect/openid-connect) and [OAuth security guidance](https://www.rfc-editor.org/rfc/rfc9700.html). A same-origin POST creates a ten-minute, single-use transaction tied to a random HttpOnly SameSite=Lax cookie. State, nonce and S256 PKCE are per transaction. Only fixed Google endpoints receive requests. The callback exchanges the code server-side and validates the RS256 signature against Google's public keys, issuer, audience, authorized party when present, time claims, nonce, subject and verified email. Google subject is unique. An email collision never links accounts. The app persists no provider tokens. New accounts use the normal profile form.

## Controls and limitations

- Salted scrypt uses N=32768, r=8, p=3 and a 64-byte result. Successful login rotates the current session. Server-side records hold SHA-256 digests of random 256-bit tokens. Seven-day absolute expiry, revocation on logout, HttpOnly and SameSite=Strict apply. HTTPS uses Secure, host-only cookies with the __Host- prefix. There is no idle timeout or all-devices revocation UI.
- Mutations require an exact trusted Origin and JSON. No cross-origin API access is enabled. OAuth callback state protects the redirect. Actor and participant checks, parameterized SQL, schema validation, React escaping, no-store API responses, CSP, framing restrictions, nosniff and HTTPS transport headers provide layered controls. Inline CSS supports Motion. Server error logs omit payloads and identifiers.
- Body limits are 12 KiB normally and 150 KiB for profiles. The browser crops supported photos up to 5 MiB and 40 megapixels. The server limits encoded image bytes to 96 KiB, decodes only single-frame 256-square WebP or JPEG, and stores a fresh WebP without source metadata. Keep native libraries patched.
- API limits apply per client IP. The general cap is 180 requests per minute. Per 15 minutes the caps are 5 registrations, 15 logins, 16 demo starts or switches and 30 Google requests. Failed logins also have a 10-attempt limit per normalized email. Profile and swap writes have 20 and 30 per minute respectively. Shared campus networks can hit these limits. Measure and tune before broad rollout. Limits reset on restart and need upstream protection against distributed abuse.
- Demo spaces are separate in-memory databases, capped at 100 for an hour each. The persistent V1 demo rows are retained and excluded from new demo sessions. Historical registered-to-demo agreements stay readable, but a V1 demo participant cannot respond from the sandbox. Resolve any outstanding mixed agreements privately before cutover.
- Registration does not prove email ownership or university enrollment. There is no password reset, MFA, account linking, moderation or automated retention process. Duplicate email feedback can reveal registration. Public launch needs an abuse response plan, ownership verification and a privacy review. A hidden profile remains visible to past exchange partners. Previously downloaded content cannot be recalled.
- The directory is sent to authenticated sessions, with polling and in-browser ranking. Load test at expected campus size. A single writer, in-memory rate limits and synchronous directory reads bound scale. Automated checks are not an independent security assessment.

## SQLite backup and recovery

Store the volume with service-only permissions. Back up before every migration and regularly thereafter. Use a consistent SQLite online backup or stop the single writer before copying the complete data directory. Example for a private, pre-created backup directory and a fresh destination filename, using Node 24 from the project root:

```sh
node --input-type=module -e "import { DatabaseSync, backup } from 'node:sqlite'; const db=new DatabaseSync(process.argv[1],{readOnly:true}); await backup(db,process.argv[2]); db.close()" /private/data/skillloop.sqlite /private/backups/skillloop-pre-v2.sqlite
```

Encrypt backups, restrict access and retain a separate off-host copy under the institution's retention policy. Restore a copy to an empty, isolated directory with the service stopped. Run SQLite integrity and foreign key checks, compare account, picture and exchange counts, then test with a staging process pointing DATA_DIR at that directory. Invalidate restored sessions before reopening public access. Keep the previous volume intact. Reconcile post-snapshot changes before switching the service. Smoke-test accounts, pictures, history and logout after restart. Use provider-native procedures for managed databases.
