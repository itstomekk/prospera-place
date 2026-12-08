import { useMemo, useState } from "react";
import { ArrowLeft, ArrowUpRight, Clock3, Heart, Mail, MapPin, MessageCircle, Search, Share2 } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { InlineUnlockBlock } from "@/components/auth/InlineUnlockBlock";
import { Logo } from "@/components/Logo";
import { Markdown } from "@/components/Markdown";
import { SEOHead } from "@/components/SEOHead";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useListings } from "@/hooks/useListings";
import { formatSats } from "@/lib/formatters";
import { cn } from "@/lib/utils";
import { CATEGORY_TAB_LABELS, Listing, ListingCategory } from "@/types/listing";

type GlasshouseView = "landing" | "browse";

const categoryOrder: ListingCategory[] = ["goods", "services", "jobs", "events", "announcements", "forum"];
const accentClass: Record<ListingCategory, string> = {
  goods: "glass-accent-goods",
  services: "glass-accent-services",
  jobs: "glass-accent-jobs",
  events: "glass-accent-events",
  announcements: "glass-accent-announcements",
  forum: "glass-accent-forum",
};

function ListingPrice({ listing }: { listing: Listing }) {
  if (!listing.basePriceUSD && !listing.priceSats) return null;
  return <span className="glass-price">{listing.priceSats ? `${formatSats(listing.priceSats)} sats` : `$${listing.basePriceUSD?.toLocaleString("en-US")}`}</span>;
}

function GlassCard({ listing, active, onClick }: { listing: Listing; active?: boolean; onClick?: () => void }) {
  return (
    <Button
      type="button"
      variant="ghost"
      onClick={onClick}
      className={cn("glass-card group", accentClass[listing.category], active && "is-active")}
      aria-pressed={onClick ? Boolean(active) : undefined}
    >
      <span className="glass-card-top"><strong>{CATEGORY_TAB_LABELS[listing.category]}</strong><small>{new Date(listing.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</small></span>
      <span className="glass-card-copy"><span>{listing.name}</span><small>{listing.shortDescription}</small></span>
      <span className="glass-card-foot"><ListingPrice listing={listing} /><span>{listing.location || listing.authorName || "Próspera"}</span><ArrowUpRight aria-hidden="true" /></span>
    </Button>
  );
}

function GlassArticle({ listing }: { listing: Listing }) {
  return (
    <article className={cn("glass-article", accentClass[listing.category])}>
      <div className="glass-article-signal" />
      <header>
        <div className="glass-article-kicker"><span>{CATEGORY_TAB_LABELS[listing.category]}</span><span>{listing.acceptsBTC ? "₿ BTC welcome" : "Community note"}</span></div>
        <h2>{listing.name}</h2>
        <p>{listing.shortDescription}</p>
      </header>
      <div className="glass-meta">
        <span><Clock3 />{new Date(listing.createdAt).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}</span>
        {listing.location && <span><MapPin />{listing.location}</span>}
        {listing.authorName && <span>By {listing.authorName}</span>}
      </div>
      <div className="glass-reading"><Markdown>{listing.longDescription || listing.shortDescription}</Markdown></div>
      {(listing.basePriceUSD || listing.priceSats) && <div className="glass-price-row"><span>Asking price</span><ListingPrice listing={listing} /></div>}
      {listing.tags.length > 0 && <div className="glass-tags">{listing.tags.slice(0, 8).map((tag) => <span key={tag}>#{tag}</span>)}</div>}
      <div className="glass-utility">
        <div><Button variant="ghost" size="sm"><Heart /> Appreciate</Button><Button variant="ghost" size="sm"><MessageCircle /> Discuss</Button><Button variant="ghost" size="icon" aria-label="Share listing"><Share2 /></Button></div>
        <InlineUnlockBlock compact />
      </div>
    </article>
  );
}

export default function DesignGlasshouse() {
  const { pathname } = useLocation();
  const view: GlasshouseView = pathname.endsWith("browse") ? "browse" : "landing";
  const { data: listings = [], isLoading } = useListings();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<ListingCategory | "all">("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const filtered = useMemo(() => listings
    .filter((listing) => category === "all" || listing.category === category)
    .filter((listing) => !query || `${listing.name} ${listing.shortDescription} ${listing.tags.join(" ")}`.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, view === "landing" ? 6 : 12), [category, listings, query, view]);
  const selected = filtered.find((listing) => listing.id === selectedId) || filtered[0];

  return (
    <div className={cn("glass-shell", `glass-${view}`)}>
      <SEOHead title={`Prismatic Glasshouse — ${view === "landing" ? "Landing" : "Browse"} study`} description="A bright .Place community marketplace design study." />
      <nav className="glass-nav" aria-label="Design comparison navigation">
        <Link to="/design" className="glass-back"><ArrowLeft /> All concepts</Link>
        <div className="glass-view-links"><Link to="/design/glasshouse-landing" className={view === "landing" ? "is-current" : ""}>Landing</Link><Link to="/design/glasshouse-browse" className={view === "browse" ? "is-current" : ""}>Browse</Link></div>
        <Link to="/" className="glass-back">Current site <ArrowUpRight /></Link>
      </nav>

      {view === "landing" && (
        <main>
          <section className="glass-hero">
            <div className="glass-brand group"><Logo className="h-24 sm:h-28" /><div><h1>.Place</h1><p>Community marketplace & forum</p></div></div>
            <p className="glass-hero-copy">A bright window into what Próspera has, needs, makes, and wants to discuss.</p>
            <div className="glass-entry"><div><Mail /><span>Open the whole community</span></div><p>Get immediate 15-minute access, then use the email link to stay signed in.</p><InlineUnlockBlock compact /></div>
          </section>
          <section className="glass-latest" aria-label="A glimpse of the latest listings">
            <div className="glass-section-heading"><div><span>Live now</span><h2>A glimpse through the glass</h2></div><Link to="/design/glasshouse-browse">Browse the full concept <ArrowUpRight /></Link></div>
            {isLoading ? <div className="glass-empty">Gathering the latest community notes…</div> : <div className="glass-card-grid">{filtered.map((listing) => <GlassCard key={listing.id} listing={listing} />)}{[0, 1, 2].map((item) => <div className="glass-ghost" key={item}><i /><b /><span /></div>)}</div>}
          </section>
        </main>
      )}

      {view === "browse" && (
        <main className="glass-browse-main">
          <header className="glass-browse-header"><div className="glass-brand group"><Logo className="h-16" /><div><h1>.Place</h1><p>Browse Próspera</p></div></div><p>The latest offers, work, events, announcements, and conversations.</p></header>
          <section className="glass-controls" aria-label="Search and categories">
            <label className="glass-search"><Search /><span className="sr-only">Search listings</span><Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search .Place…" /></label>
            <div className="glass-categories"><Button variant={category === "all" ? "secondary" : "ghost"} size="sm" onClick={() => setCategory("all")}>All</Button>{categoryOrder.map((item) => <Button key={item} variant={category === item ? "secondary" : "ghost"} size="sm" className={accentClass[item]} onClick={() => setCategory(item)}>{CATEGORY_TAB_LABELS[item]}</Button>)}</div>
          </section>
          {isLoading ? <div className="glass-empty">Gathering the latest community notes…</div> : filtered.length === 0 ? <div className="glass-empty">No matching notes.</div> : <div className="glass-workspace"><div className="glass-card-grid">{filtered.slice(0, 6).map((listing) => <GlassCard key={listing.id} listing={listing} active={selected?.id === listing.id} onClick={() => setSelectedId(listing.id)} />)}</div>{selected && <GlassArticle listing={selected} />}</div>}
        </main>
      )}
    </div>
  );
}