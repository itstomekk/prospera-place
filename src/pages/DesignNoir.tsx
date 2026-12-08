import { useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowLeft, ArrowUpRight, Clock3, Heart, Mail, MapPin, MessageCircle, Search, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InlineUnlockBlock } from "@/components/auth/InlineUnlockBlock";
import { Logo } from "@/components/Logo";
import { Markdown } from "@/components/Markdown";
import { SEOHead } from "@/components/SEOHead";
import { useListings } from "@/hooks/useListings";
import { formatSats } from "@/lib/formatters";
import { CATEGORY_TAB_LABELS, Listing, ListingCategory } from "@/types/listing";
import { cn } from "@/lib/utils";

type NoirVariant = "board" | "paper" | "directory";

const categoryOrder: ListingCategory[] = ["goods", "services", "jobs", "events", "announcements", "forum"];

const variantCopy: Record<NoirVariant, { name: string; kicker: string; intro: string }> = {
  board: {
    name: "Neighborhood Board",
    kicker: "What is moving around Próspera",
    intro: "A living noticeboard for things to buy, work to do, people to meet, and ideas worth discussing.",
  },
  paper: {
    name: "Island Paper",
    kicker: "The community edition",
    intro: "Local opportunities and conversations, edited into a calm daily front page for Próspera and Roatán.",
  },
  directory: {
    name: "Community Index",
    kicker: "People, offers, events, ideas",
    intro: "A clear directory of what the community has, needs, knows, and wants to talk about.",
  },
};

const accentClass: Record<ListingCategory, string> = {
  goods: "noir-accent-goods",
  services: "noir-accent-services",
  jobs: "noir-accent-jobs",
  events: "noir-accent-events",
  announcements: "noir-accent-announcements",
  forum: "noir-accent-forum",
};

function ListingPrice({ listing }: { listing: Listing }) {
  if (!listing.basePriceUSD && !listing.priceSats) return null;
  return (
    <div className="noir-price">
      {listing.priceSats ? `${formatSats(listing.priceSats)} sats` : `$${listing.basePriceUSD?.toLocaleString("en-US")}`}
    </div>
  );
}

function ListingPreview({ listing, active, onClick, variant }: { listing: Listing; active: boolean; onClick: () => void; variant: NoirVariant }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn("noir-preview group text-left", `noir-preview-${variant}`, accentClass[listing.category], active && "is-active")}
      aria-pressed={active}
    >
      <div className="noir-preview-topline">
        <span>{CATEGORY_TAB_LABELS[listing.category]}</span>
        <span>{new Date(listing.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</span>
      </div>
      <div className="noir-preview-body">
        <h3>{listing.name}</h3>
        <p>{listing.shortDescription}</p>
      </div>
      <div className="noir-preview-footer">
        <ListingPrice listing={listing} />
        <span>{listing.location || listing.authorName || "Próspera community"}</span>
        <ArrowUpRight aria-hidden="true" />
      </div>
    </button>
  );
}

function ListingArticle({ listing, variant }: { listing: Listing; variant: NoirVariant }) {
  return (
    <article className={cn("noir-article", `noir-article-${variant}`, accentClass[listing.category])}>
      <div className="noir-article-accent" />
      <header className="noir-article-header">
        <div className="noir-article-kicker">
          <span>{CATEGORY_TAB_LABELS[listing.category]}</span>
          <span>{listing.acceptsBTC ? "₿ BTC welcome" : "Community note"}</span>
        </div>
        <h2>{listing.name}</h2>
        <p className="noir-deck">{listing.shortDescription}</p>
      </header>

      <div className="noir-meta-strip">
        <div><Clock3 aria-hidden="true" /><span>{new Date(listing.createdAt).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}</span></div>
        {listing.location && <div><MapPin aria-hidden="true" /><span>{listing.location}</span></div>}
        {listing.authorName && <div><span>By {listing.authorName}</span></div>}
      </div>

      <div className="noir-reading-copy">
        <Markdown>{listing.longDescription || listing.shortDescription}</Markdown>
      </div>

      {(listing.basePriceUSD || listing.priceSats) && (
        <div className="noir-price-band">
          <span>Asking price</span>
          <ListingPrice listing={listing} />
          {listing.basePriceUSD && listing.priceSats && <small>about ${listing.basePriceUSD.toLocaleString("en-US")}</small>}
        </div>
      )}

      {listing.tags.length > 0 && (
        <div className="noir-tags" aria-label="Tags">
          {listing.tags.slice(0, 8).map((tag) => <span key={tag}>#{tag}</span>)}
        </div>
      )}

      <div className="noir-utility-zone">
        <div className="noir-actions">
          <Button variant="ghost" size="sm"><Heart /> Appreciate</Button>
          <Button variant="ghost" size="sm"><MessageCircle /> Discuss</Button>
          <Button variant="ghost" size="icon" aria-label="Share listing"><Share2 /></Button>
        </div>
        <InlineUnlockBlock compact />
      </div>
    </article>
  );
}

export default function DesignNoir() {
  const { pathname } = useLocation();
  const variant: NoirVariant = pathname.endsWith("noir-paper") ? "paper" : pathname.endsWith("noir-directory") ? "directory" : "board";
  const copy = variantCopy[variant];
  const { data: listings = [], isLoading } = useListings();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<ListingCategory | "all">("all");
  const filtered = useMemo(() => listings
    .filter((listing) => category === "all" || listing.category === category)
    .filter((listing) => !query || `${listing.name} ${listing.shortDescription} ${listing.tags.join(" ")}`.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 6), [listings, category, query]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = filtered.find((listing) => listing.id === selectedId) || filtered[0];

  return (
    <div className={cn("noir-shell", `noir-${variant}`)}>
      <SEOHead title={`${copy.name} — Design study`} description={`${copy.name}, an Editorial Noir design study for .Place.`} />
      <nav className="noir-nav" aria-label="Design comparison navigation">
        <Link to="/design" className="noir-back"><ArrowLeft /> All concepts</Link>
        <div className="noir-variant-links">
          {(["board", "paper", "directory"] as NoirVariant[]).map((item) => (
            <Link key={item} to={`/design/noir-${item}`} className={item === variant ? "is-current" : ""}>{variantCopy[item].name}</Link>
          ))}
        </div>
        <Link to="/" className="noir-back">Current site <ArrowUpRight /></Link>
      </nav>

      <main>
        <section className="noir-intro">
          <div className="noir-brand group">
            <Logo className="h-16 sm:h-20" />
            <div><span>.Place</span><small>Próspera · Roatán</small></div>
          </div>
          <div className="noir-intro-copy">
            <span className="noir-eyebrow">{copy.kicker}</span>
            <h1>Find your place<br />in the community.</h1>
            <p>{copy.intro}</p>
          </div>
          <div className="noir-entry">
            <div className="noir-entry-heading"><Mail /><span>Open the whole board</span></div>
            <p>Enter your email for immediate 15-minute access. Use the link we send to stay signed in.</p>
            <InlineUnlockBlock compact />
          </div>
        </section>

        <section className="noir-marketplace" aria-label="Latest community listings">
          <div className="noir-marketplace-heading">
            <div><span className="noir-section-number">01</span><h2>Latest from the board</h2></div>
            <label className="noir-search"><Search /><span className="sr-only">Search listings</span><Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search .Place…" /></label>
          </div>

          <div className="noir-categories" aria-label="Listing categories">
            <Button variant={category === "all" ? "secondary" : "ghost"} size="sm" onClick={() => setCategory("all")}>All</Button>
            {categoryOrder.map((item) => (
              <Button key={item} variant={category === item ? "secondary" : "ghost"} size="sm" className={accentClass[item]} onClick={() => setCategory(item)}>{CATEGORY_TAB_LABELS[item]}</Button>
            ))}
          </div>

          {isLoading ? (
            <div className="noir-loading">Gathering the latest community notes…</div>
          ) : filtered.length === 0 ? (
            <div className="noir-loading">No matching notes.</div>
          ) : (
            <div className="noir-workspace">
              <div className="noir-listing-grid">
                {filtered.map((listing) => <ListingPreview key={listing.id} listing={listing} active={selected?.id === listing.id} onClick={() => setSelectedId(listing.id)} variant={variant} />)}
              </div>
              {selected && <ListingArticle listing={selected} variant={variant} />}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}