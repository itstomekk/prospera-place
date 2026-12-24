// Public address of this site, e.g. https://prospera-place.pages.dev (no trailing slash).
// Filled in at build time from SITE_URL in wrangler.toml (see scripts/site-url.ts and vite.config.ts).
declare const __SITE_URL__: string;

export const SITE_URL: string = __SITE_URL__;
