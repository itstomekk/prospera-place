# .Place

The community marketplace and forum for Próspera and Roatán: goods, services, events, jobs and
announcements, with prices in sats. Live at https://prospera.place (after cutover; until then the new
build runs at https://prospera-place.pages.dev).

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

Technical notes, setup and operations are in [HANDOFF.md](HANDOFF.md).

## License

MIT, see [LICENSE](LICENSE).
