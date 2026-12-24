// The site's public address lives in ONE place: SITE_URL under [vars] in wrangler.toml.
// Pages Functions read it as env.SITE_URL; the build (vite.config.ts, generate-sitemap.ts) reads it from here.
// Going back to the real domain later = change that one line in wrangler.toml and push.

import { readFileSync } from "fs";
import { resolve } from "path";

export function readSiteUrl(): string {
  const toml = readFileSync(resolve(process.cwd(), "wrangler.toml"), "utf8");
  const m = /^SITE_URL\s*=\s*"([^"]+)"/m.exec(toml);
  if (!m) throw new Error('wrangler.toml: SITE_URL = "https://..." missing under [vars]');
  return m[1].replace(/\/+$/, "");
}
