# Próspera.Place migration handoff

Status: PARTIAL. Pages and D1 are deployed, but email login is not configured, the requested external events-box integration was not found in the exported or live frontend, and functional and security gaps remain. Do not cut over yet.

- Repo: https://github.com/itstomekk/prospera-place
- Preview: https://prospera-place.pages.dev
- D1: `1a787745-db85-41a9-a2af-b7cbdb213077`
- Snapshot 2026-12-07, old dump / D1: listings 826/826 (820 approved); comments 423/423; thumbs 1,570/1,570; comment likes 5/5; profiles 28/28; roles 1/1; captured emails 0/0. The original brief's counts are older. Reconcile changes since the snapshot before cutover.
- 105 uploaded files copied. Old image URLs were rewritten to the Pages copy. New uploads are capped at 1.5 MB and stored in D1. There is no per-user storage quota yet.
- Supabase authentication replaced with emailed one-time link/code, signed HttpOnly session cookies, and a password login for admins. Existing users retain their profile IDs; passwords cannot be migrated. Session/admin secrets were set. Admin password file: `C:\Users\Lenovo\.secrets\prospera-place-admin.txt`; session secret file: `C:\Users\Lenovo\.secrets\prospera-place-session.txt`.
- Email: Resend integration exists, but no account/key is configured. Set Pages secrets `RESEND_API_KEY` and `EMAIL_FROM` with a verified sender. Until then email login and user actions requiring login do not work. Mail-security scanners may consume magic links, and regular-user code entry is not yet available; fix and test before cutover.
- AI: bulk parser uses Workers AI. Local stub smoke passed, but a real production AI request has not been verified.
- The old Lovable MCP listing tools and sudo API were removed; multiple thumbs are now admin-only. Public endpoints and migrated UI do not fully replace those integrations.
- The brief mentions a Prospera.Events events box, but no corresponding integration was found in the fresh exported frontend or live bundle. The new events endpoint brief was absent. No events-box integration was implemented; locate its actual source and wire a single configurable endpoint before cutover. Prospera.Events and bitcoin-roatan-info also read the old .Place Supabase listings: coordinate their change to `https://prospera-place.pages.dev/api/listings?category=events` before disabling the old backend.
- Security review: public listing responses expose contact fields and user IDs; review privacy expectations. Signed-in users can self-publish and reapprove their own recent listings; confirm moderation requirements. URL schemes, concurrent rate limits and upload quotas need hardening.
- Verification: local build and frontend/Functions type checks passed. Local smoke reported 41/41 in a run overlapping a test edit; production read endpoints and copied media returned 200; remote admin password login and all-listings query succeeded. Counts rechecked after deleting a smoke-test email. Production authenticated write paths and email delivery have not been completely verified. GitHub Actions deploy run 48002372056 passed. Screenshot comparison on five routes at desktop/mobile: layouts largely match; new pages show several thumbs counts absent on old screenshots, and home tag order differs; cause unconfirmed. No console errors in that comparison. Sitemap now generates from the D1-backed API at build time (824 URLs at verification).

## Cutover, only after explicit approval

1. Fix and verify the open issues above, configure Resend and test a real user magic-link login, post, comment, upload, admin flows and Workers AI. Re-dump and reconcile every table and upload since 2026-12-07; resolve any conflicts. Check backups and domain expiry.
2. Coordinate the two dependent sites' old Supabase reads. Confirm the events-box source and switch it to the verified new events endpoint when available.
3. In Cloudflare Pages attach `prospera.place` (and `www` if used), following Cloudflare's DNS instructions without disrupting existing mail records. Verify the domain, login, writes, media, SEO and social preview.
4. Once verified, detach the domain from Lovable and unpublish the old project, but keep it undeleted for at least two weeks. Do not disable the old database until all consumers have migrated and rollback is no longer needed.

## Local development

`npm ci`, `npm run build`, `npx tsc -p functions/tsconfig.json`, and `npx --yes wrangler@4 pages dev dist`. The Pages project binds `DB` and `AI` via `wrangler.toml`. Raw snapshots, seeds and local operations are under ignored `ops/` and the separate `lovable-migration/export/`; do not commit them. Never commit credentials or user data.
