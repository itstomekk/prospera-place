# .Place migration handoff (round 2, 2026-12-24)

Status: DONE for everything that can move without email or a domain. The site, data, API, sudo-api (Agora) and MCP
run on Cloudflare. Still open: email login (paused by Tomek, no Resend account) and the domain (prospera.place is not
renewed for now). Nothing in Lovable, DNS or the old Supabase was changed.

- Repo: https://github.com/itstomekk/prospera-place (public, MIT). Each push to main deploys via GitHub Actions
  (last run green: https://github.com/itstomekk/prospera-place/actions/runs/51683028629).
- Site: https://prospera-place.pages.dev (sends `X-Robots-Tag: noindex` on pages.dev).
- D1: `prospera-place`, id `1a787745-db85-41a9-a2af-b7cbdb213077`.

## The site address: one line

`SITE_URL = "https://prospera-place.pages.dev"` under `[vars]` in `wrangler.toml`. Pages Functions read it as
`env.SITE_URL`; the build reads it through `scripts/site-url.ts` (vite `define` for app code via `src/lib/site.ts`,
`%SITE_URL%` in `index.html`, `public/robots.txt`, `public/llms.txt`; the sitemap generator). It drives canonical
links, og:url, og:image, JSON-LD, sitemap, robots.txt, llms.txt, listing share links, the QR code on `/tv` and MCP
answers. (New upload URLs use the address the upload was sent to, so they stay valid on pages.dev.) To go back to the real domain: set `SITE_URL = "https://prospera.place"` and push (and attach
the domain in Cloudflare Pages, see Cutover). Brand text ".Place" / "Prospera.place" stays as text.

No email address at a prospera.* domain is shown to visitors (the contact address is agora@thebitcoindistrict.com).

## Data (backup of 2026-12-24 vs D1, all equal)

profiles 28/28, user_roles 1/1, captured_emails 0/0, listings 834/834 (8 new since 2026-12-07 inserted, 3 updated
because their old-side updated_at was newer), comments 423/423, comment_likes 5/5, listing_thumbs 1570/1570.
D1 was exported first to `ops/d1-before-round2.sql` (gitignored). No rows were deleted. Line endings in 515 listings
and 38 comments were normalised from CRLF to LF (a seed artefact; text unchanged otherwise). Two new image files from
the new listings were copied to `public/media` (107 files in total) and their URLs rewritten. User ids are kept.
New infrastructure tables: auth_tokens, rate_limits, uploads (new uploads, empty now).

## What was replaced and how

- Auth: Supabase auth became one-time email login code/link + HMAC-signed HttpOnly session cookie, plus admin
  password login. Users keep their profile ids. Email login only works once `RESEND_API_KEY` exists (paused).
- Storage: old files in `public/media`; new uploads in D1 (1.5 MB per file, 10 MB per user, 300 MB in total, quota
  checked inside the INSERT so parallel uploads cannot pass it), served by `functions/uploads/[name].ts` with a
  sandbox CSP.
- AI: bulk import parser uses Workers AI (`AI_MODEL` in wrangler.toml). Tested live: real parse of 2 listings.
- sudo-api (Agora automation): drop-in port at `<SITE_URL>/sudo-api` with the same paths, bodies and answers, header
  `x-sudo-key` (secret `SUDO_API_KEY`, value only in `C:\Users\Lenovo\.secrets\prospera-place-sudo.txt`). Safer:
  admin-update has a column allowlist, `like` takes only the header key (the old `?key=` is refused), uploads max
  1.5 MB, `javascript:`/`data:` links refused, failed keys rate-limited.
- MCP: the old read-only `mcp` function is ported to `POST /mcp` (tools `search_listings`, `get_listing`).
- `cleanup-incomplete-listings`: not ported. Nothing calls it (no caller in the code, no cron in the database).
- Listings read for scripts: `GET /api/listings` with `category`, `status` (non-approved needs the sudo key),
  `created_since`, `updated_since`, `from`, `q`, `tag`, `fields`, `order`, `limit`, `offset`; documented in README.
- Hardening: link scheme allowlist, per-user upload quota, D1 rate limits that hold under parallel requests (single
  atomic upsert), owners may edit only for 60 minutes and cannot re-approve a listing a moderator rejected or set to
  pending, account emails never returned. Listing contact fields stay public on purpose, as on the old site.
  Signed-in users can still publish directly, as on the old site.

Consumers and the exact change each needs: [CONSUMERS.md](CONSUMERS.md).

## Verification (2026-12-24, all against https://prospera-place.pages.dev)

- `scripts/admin_check.py`: 28/28. Admin password login, create, edit, approve, feature, upload image, comment,
  comment like, thumbs, real Workers AI bulk parse and save, duplicate skip, delete. Totals before and after equal.
- `scripts/sudo_check.py`: 57/57. Every sudo-api route, key rules, allowlists, listings filters, MCP. Rows removed.
- Test uploads removed: `uploads` table has 0 rows. No leftover test rows (checked by name).
- `ops/domain_check.py`: every route, feed, API answer and the built JS/CSS of .Place and Prospera.events fetched and
  searched for links to prospera.place/.events/.center: 0 found. QR code on `/tv` decodes to
  `https://prospera-place.pages.dev`. noindex header present.
- Screenshots: the old build is unreachable (Lovable preview 401, domain expired), so new screenshots of `/`, `/about`,
  `/submit`, `/tv`, `/tvmulti` were set next to the 2026-12-07 screenshots of the old live site
  (`ops/qa-r2/`). Same layout and text; only listing content differs (new data). No console errors.
- Not tested: real email login (no key), a real user's own-session flows on production (needs email), the Agora job
  itself (only its API calls were replayed).

## Secrets

- Set on Pages: SESSION_SECRET, ADMIN_PASSWORD, SUDO_API_KEY. Values only in `C:\Users\Lenovo\.secrets\prospera-place-*.txt`.
- Tomek must set later (email paused): RESEND_API_KEY, EMAIL_FROM.
- GitHub Actions: CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID (set).

## Cutover, only after Tomek says so

1. Point the Agora job at the new sudo-api and listings read (CONSUMERS.md section 1) and watch one daily run.
2. If the domain is renewed: in Cloudflare Pages add `prospera.place` (and www) as custom domain, keep any mail
   records, set `SITE_URL = "https://prospera.place"` in wrangler.toml and push; change the consumers' base URLs
   (CONSUMERS.md). Check `/`, a listing page, `/tv` QR, sitemap, robots.txt and that noindex is gone on the domain.
3. Merge the bitcoinroatan.info pull request (https://github.com/itstomekk/bitcoin-roatan/pull/5) when Tomek approves.
4. Keep the Lovable project and Supabase for two weeks as rollback, then retire them.

## Local development

`npm ci`, `npm run build`, `npx tsc -p functions/tsconfig.json`, `npx --yes wrangler@4 pages dev dist`. `ops/` is
gitignored (snapshots, merge SQL, logs). Never commit credentials or user data.
