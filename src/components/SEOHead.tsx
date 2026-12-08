import { Helmet } from "react-helmet-async";

interface SEOHeadProps {
  title: string;
  description: string;
  canonical?: string;
  /** When true, render `title` exactly as given (no brand suffix). Used for the homepage. */
  rawTitle?: boolean;
  /** Optional OG/Twitter preview image URL. */
  image?: string;
  /** Optional JSON-LD structured data object(s) injected into <head>. */
  jsonLd?: Record<string, unknown> | Record<string, unknown>[];
  /** When true, tell crawlers not to index this route (admin, login, 404 states). */
  noindex?: boolean;
}

export function SEOHead({ title, description, canonical, rawTitle, image, jsonLd, noindex }: SEOHeadProps) {
  const siteTitle = ".Place";
  const fullTitle = rawTitle || title === siteTitle || title.includes(siteTitle)
    ? title
    : `${title} | ${siteTitle}`;

  const jsonLdArray = jsonLd ? (Array.isArray(jsonLd) ? jsonLd : [jsonLd]) : [];

  return (
    <Helmet>
      <title>{fullTitle}</title>
      <meta name="description" content={description} />
      {noindex && <meta name="robots" content="noindex" />}
      {canonical && <link rel="canonical" href={canonical} />}
      <meta property="og:title" content={fullTitle} />
      <meta property="og:description" content={description} />
      <meta property="og:type" content="website" />
      {canonical && <meta property="og:url" content={canonical} />}
      {image && <meta property="og:image" content={image} />}
      <meta name="twitter:card" content={image ? "summary_large_image" : "summary"} />
      <meta name="twitter:title" content={fullTitle} />
      <meta name="twitter:description" content={description} />
      {image && <meta name="twitter:image" content={image} />}
      {jsonLdArray.map((data, i) => (
        <script key={i} type="application/ld+json">
          {JSON.stringify(data)}
        </script>
      ))}
    </Helmet>
  );
}
