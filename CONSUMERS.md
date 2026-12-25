# Who else uses the .Place backend, and what to change at cutover

Each consumer below still talks to the old Lovable/Supabase backend of .Place. The new API on Cloudflare Pages answers
the same questions. Change each consumer only after the new API is checked, and before the old Supabase project is
switched off. Base URL: `https://prospera-place.pages.dev`. The prospera.place domain is not renewed for now
(Tomek, 2026-12-24), so every address below is the pages.dev one. If the domain comes back, replace the base URL in
each consumer at the same time as `SITE_URL` in this repo's `wrangler.toml`.
No values of secrets are in this file.

## 1. Agora job (posts listings, comments, likes and images)

File: `C:\Users\Lenovo\Documents\Claude\Scheduled\agora-listings-daily\SKILL.md` (and the state file it reads,
`.agora-state.json` in the Agora working folder).

### Writes: `sudo-api`

Same paths, bodies and answers as before. Only the base URL and the key change.

| What | Old | New |
|---|---|---|
| Base URL (SKILL.md Step 6a, line `BASE=...`, and `sudo_api_base` in `.agora-state.json`) | `https://cwhrvvqpkmqcdkpyqktv.supabase.co/functions/v1/sudo-api` | `https://prospera-place.pages.dev/sudo-api` |
| Key (`sudo_api_key` in `.agora-state.json`) | old Supabase function secret | new value from `C:\Users\Lenovo\.secrets\prospera-place-sudo.txt` |

Exact replacement for Step 6a:

```bash
BASE="https://prospera-place.pages.dev/sudo-api"
```

Differences the job must know:

- `/like` accepts only the `x-sudo-key` header. The old `?key=claudetomek` URL parameter is gone (SKILL.md line
  "legacy `?key=claudetomek` still works" is no longer true).
- `/admin-update` writes only allowlisted columns: every listing field the site uses plus `created_at` and `user_id`
  for listings; `author`, `content`, `created_at`, `user_id`, `listing_id` for comments. Other columns answer 400.
- `/upload` takes files up to 1.5 MB (was 6 MB) and stores them in the site's database. Shrink larger photos first,
  for example:
  ```bash
  python3 -c "from PIL import Image;im=Image.open('$F');im.thumbnail((1600,1600));im.convert('RGB').save('/tmp/up.jpg',quality=82)"
  URL=$(curl -s -X POST "$BASE/upload" -H "x-sudo-key: $SUDO_KEY" -F "file=@/tmp/up.jpg;type=image/jpeg" | python3 -c "import sys,json;print(json.load(sys.stdin).get('url',''))")
  ```
  The returned URL now points at `https://prospera-place.pages.dev/uploads/<id>.jpg` instead of Supabase Storage.
- Links in `website` and `cta_link` must be `http(s)`, `mailto`, `tel` or scheme-less; `javascript:` and `data:` answer 400.
- A missing listing or comment answers 404 where the old function answered 500.

### Reads: Step 3c dedup query

Old (SKILL.md Step 3c):

```bash
curl -s "https://cwhrvvqpkmqcdkpyqktv.supabase.co/rest/v1/listings?select=id,name,short_description,author_name,event_date,created_at&order=created_at.desc&limit=200" \
  -H "apikey: $ANON" -H "Authorization: Bearer $ANON" > /tmp/recent_listings.json
```

New (no key needed, same JSON array of rows, approved listings only, exactly like the old anon key saw them):

```bash
curl -s "https://prospera-place.pages.dev/api/listings?fields=id,name,short_description,author_name,event_date,created_at&order=created_at.desc&limit=200" > /tmp/recent_listings.json
```

"Last 60 days" variant: add `&created_since=$(date -u -d '60 days ago' +%F)`.
Other filters the job can use: `category=events`, `updated_since=<ISO>`, `from=YYYY-MM-DD` (events dated on or after,
plus undated), `q=<text>`, `tag=<tag>`, `offset=<n>`, `order=updated_at.desc|created_at.asc|event_date.asc`.
`status=pending|rejected|all` also works when the request carries the `x-sudo-key` header. The total match count is in
the `x-total-count` response header. Full list: README, "Listings API".

## 2. Prospera.events (Place events on its calendar)

File: `prospera-events/wrangler.toml`, `PLACE_URL = "https://prospera-place.pages.dev"`. Since 2026-12-24 Prospera.events
reads `<PLACE_URL>/api/listings?category=events` (the new API, no key) and links Place listings to
`<PLACE_URL>/?listing=<id>`. The old `PLACE_SUPABASE_KEY` secret is unused (only read if `PLACE_LISTINGS_URL` is set
back to the old supabase.co URL).

## 3. bitcoinroatan.info "Next Bitcoin Event" box

File: `bitcoin-roatan-info/src/components/BitcoinEventsBox.tsx`. Pull request on branch `place-api-events` switches it to
`/api/listings?category=events&q=bitcoin&from=<today>&order=event_date.asc&limit=20`, which applies the same filters
the old PostgREST query did, and points the box's fallback link and the home page .Place tile at
`https://prospera-place.pages.dev`. Base URL constant: `PLACE_API`. Merge it when Tomek approves:
https://github.com/itstomekk/bitcoin-roatan/pull/5

## 4. MCP clients (AI agents)

Old endpoint `https://cwhrvvqpkmqcdkpyqktv.supabase.co/functions/v1/mcp`, new `https://prospera-place.pages.dev/mcp`
(Streamable HTTP, JSON answers, read-only tools `search_listings` and `get_listing`). Update any agent config that
points at the old URL.
