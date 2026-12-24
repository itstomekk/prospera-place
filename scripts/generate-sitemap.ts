// Runs before `vite dev` and `vite build` (predev/prebuild hooks); writes public/sitemap.xml.
// Reads approved listing ids from the site's own API (D1 behind /api/listings?select=sitemap) so each
// /listing/:id has its own entry. Override the source with SITEMAP_API=<url>. If the API cannot be
// reached, the committed public/sitemap.xml is left unchanged instead of being overwritten with no listings.

import { writeFileSync } from "fs";
import { resolve } from "path";
import { readSiteUrl } from "./site-url";

// Public address from SITE_URL in wrangler.toml (the one place it is set).
const BASE_URL = readSiteUrl();
const SITEMAP_API = process.env.SITEMAP_API || `${BASE_URL}/api/listings?select=sitemap`;

interface SitemapEntry {
  path: string;
  lastmod?: string;
  changefreq?: "always" | "hourly" | "daily" | "weekly" | "monthly" | "yearly" | "never";
  priority?: string;
}

// NOTE: ?category= URLs are intentionally excluded — they are client-side
// filters of the homepage, and their canonical points at "/", so Google
// would treat them as duplicates.
const staticEntries: SitemapEntry[] = [
  { path: "/", changefreq: "daily", priority: "1.0" },
  { path: "/about", changefreq: "monthly", priority: "0.5" },
  { path: "/privacy", changefreq: "monthly", priority: "0.3" },
  { path: "/submit", changefreq: "monthly", priority: "0.5" },
];

// Internal-only routes intentionally excluded from the sitemap and blocked
// via robots.txt: /bulksubmit, /colors, /admin, /manage, /profile, /tv.

async function fetchListingEntries(): Promise<SitemapEntry[] | null> {
  try {
    const res = await fetch(SITEMAP_API);
    if (!res.ok) {
      console.warn(`sitemap: failed to fetch listings (${res.status})`);
      return null;
    }
    const rows = (await res.json()) as { id: string; updated_at: string | null }[];
    return rows.map((r) => ({
      path: `/listing/${r.id}`,
      lastmod: r.updated_at ? new Date(r.updated_at).toISOString().split("T")[0] : undefined,
      changefreq: "weekly" as const,
      priority: "0.6",
    }));
  } catch (err) {
    console.warn("sitemap: error fetching listings:", err);
    return null;
  }
}

function generateSitemap(entries: SitemapEntry[]) {
  const urls = entries.map((e) =>
    [
      `  <url>`,
      `    <loc>${BASE_URL}${e.path}</loc>`,
      e.lastmod ? `    <lastmod>${e.lastmod}</lastmod>` : null,
      e.changefreq ? `    <changefreq>${e.changefreq}</changefreq>` : null,
      e.priority ? `    <priority>${e.priority}</priority>` : null,
      `  </url>`,
    ]
      .filter(Boolean)
      .join("\n"),
  );

  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`,
    ...urls,
    `</urlset>`,
    ``,
  ].join("\n");
}

const listingEntries = await fetchListingEntries();
if (!listingEntries) {
  console.warn("sitemap: keeping the existing public/sitemap.xml");
} else {
  const all = [...staticEntries, ...listingEntries];
  writeFileSync(resolve("public/sitemap.xml"), generateSitemap(all));
  console.log(`sitemap.xml written (${all.length} entries, ${listingEntries.length} listings)`);
}
