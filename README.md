# .Place

The community marketplace and forum for Próspera and Roatán: goods, services, events, jobs and
announcements, with prices in sats. Runs at https://prospera-place.pages.dev. The prospera.place domain is not
renewed for now; the address lives in one line, `SITE_URL` in `wrangler.toml` (see HANDOFF.md).

## What people can do

- Browse and filter listings by category, read details, and open a listing by its own link.
- Sign in with a one-time email code, then give thumbs up, comment, like comments and post listings.
- Paste an image into a post; it is shrunk in the browser and stored by the site.
- Show the latest listings on a TV screen (`/tv`, `/tvmulti`).
- Admins approve, edit, feature and delete listings at `/admin`, and import a batch of notes at
  `/bulksubmit` (an AI model turns pasted text into listings).

## Where it runs

A static React site on Cloudflare Pages, with a small API (Pages Functions) and a Cloudflare D1
database. Every push to `main` deploys through GitHub Actions.

Technical notes, setup and operations are in [HANDOFF.md](HANDOFF.md). Other sites and scripts that read or write
.Place, and what each must change at cutover, are in [CONSUMERS.md](CONSUMERS.md).

## API for scripts and other sites

Base URL: `https://prospera-place.pages.dev` (the `SITE_URL` in `wrangler.toml`).

### Listings API (public, read-only, CORS `*`)

`GET /api/listings` returns a JSON array of approved listing rows (the same columns the old Supabase table had;
`tags` is an array, flags are booleans). The page itself uses `?latest=N`, `?id=<uuid>` and `?category=<c>`.
Scripts can add any of these:

| Parameter | Meaning |
|---|---|
| `category` | `goods`, `services`, `events`, `jobs`, `announcements`, `forum` |
| `from=YYYY-MM-DD` | events dated on or after this day, plus undated ones |
| `updated_since`, `created_since` | ISO 8601 date or timestamp, inclusive |
| `q` | text in name, short or long description or event host (case-insensitive), or an exact tag |
| `tag` | exact tag |
| `fields` | comma list of columns to return, for example `id,category,status,created_at,updated_at` |
| `order` | `created_at.desc` (default), `created_at.asc`, `updated_at.desc`, `updated_at.asc`, `event_date.asc` |
| `limit`, `offset` | page size 1-1000 (default 1000) and offset; the total is in the `x-total-count` header |
| `status` | `approved` (default). `pending`, `rejected` or `all` need the `x-sudo-key` header |

Bad values answer 400 with `{error}`. Account emails are never returned; the contact fields of a listing
(`email`, `phone_number`, `website`, `instagram`) are public on purpose, as on the old site.

### sudo-api (automation, key required)

`/sudo-api/listing` (POST create, DELETE), `/sudo-api/listing-update`, `/sudo-api/admin-update`,
`/sudo-api/comment` (POST, DELETE by id or by listing+author+content prefix), `/sudo-api/upload`, `/sudo-api/like`.
Every call needs the header `x-sudo-key` (Pages secret `SUDO_API_KEY`). It is a drop-in port of the old Supabase
edge function; the request and answer shapes are documented at the top of `functions/sudo-api/[[path]].ts`.

### MCP (AI agents, read-only)

`POST /mcp`: a minimal Model Context Protocol server (Streamable HTTP, JSON answers) with the tools
`search_listings` and `get_listing`.

## Checks

- `python scripts/sudo_check.py <base> <key-file>`: full sudo-api, listings filter and MCP check; removes its rows.
- `python scripts/harden_check.py`: local only; link schemes, owner rules, upload quota and rate limits under parallel requests.

## License

MIT, see [LICENSE](LICENSE).
