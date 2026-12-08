/**
 * TV.tsx — Digital signage page for displaying latest listings on a TV browser.
 *
 * Cycles through the 10 newest listings every 15 seconds.
 * Left panel: full listing card (large type). Right panel: comments, with a
 * pinned "Test Prospera.place!" call-to-action rendered as the first comment.
 * No top bar — the QR code lives inside the pinned comment.
 * Slide dots stay hidden until the pointer nears the bottom edge.
 */

import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { commentsApi, countsApi } from "@/lib/api";
import { Listing, CATEGORY_LABELS } from "@/types/listing";
import { CATEGORIES, calculateSats } from "@/config/categories";
import { formatSats, formatUSD, formatDateTimeHonduras } from "@/lib/formatters";
import { formatNextEventDate, formatEventTime } from "@/lib/eventDateUtils";
import { MapPin, Clock, ThumbsUp, MessageCircle, Globe, Mail, Instagram } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Markdown } from "@/components/Markdown";
import { SEOHead } from "@/components/SEOHead";
import { useLatestListings } from "@/hooks/useLatestListings";

const ROTATE_INTERVAL = 15_000; // ms per listing
const SITE_URL = "https://prospera.place";
const QR_SRC = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(SITE_URL)}`;

/** Aggregate engagement counts (thumbs + comments per listing) — non-blocking */
function useEngagement() {
  return useQuery({
    queryKey: ["tv-engagement"],
    queryFn: async () => {
      const res = await countsApi.get();
      const thumbs = new Map<string, number>(Object.entries(res.thumbs));
      const comments = new Map<string, number>(Object.entries(res.comments));
      return { thumbs, comments };
    },
    refetchInterval: 60_000,
  });
}

/** The 10 most recent comments for a specific listing */
function useListingComments(listingId: string) {
  return useQuery({
    queryKey: ["tv-comments", listingId],
    queryFn: async () => {
      return await commentsApi.list(listingId, { desc: true, limit: 10 });
    },
    refetchInterval: 30_000,
  });
}

export default function TV() {
  // Only 10 newest rows, minimal columns → fast first paint
  const { data: topListings = [] } = useLatestListings(10);
  const { data: engagement } = useEngagement();
  const [currentIndex, setCurrentIndex] = useState(0);
  const [showDots, setShowDots] = useState(false);

  // Auto-rotate through listings
  useEffect(() => {
    if (topListings.length === 0) return;
    const timer = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % topListings.length);
    }, ROTATE_INTERVAL);
    return () => clearInterval(timer);
  }, [topListings.length]);

  // Reveal slide dots only when the pointer approaches the bottom edge
  useEffect(() => {
    const onMove = (e: MouseEvent) => setShowDots(window.innerHeight - e.clientY < 80);
    window.addEventListener("mousemove", onMove);
    return () => window.removeEventListener("mousemove", onMove);
  }, []);

  const listing = topListings[currentIndex % Math.max(topListings.length, 1)];

  const seo = (
    <SEOHead
      title="Digital Signage"
      description="Live digital signage view of the newest community notes on .Place — goods, services, events, and discussions from Próspera and Roatán."
      canonical="https://prospera.place/tv"
    />
  );

  if (!listing) {
    // Lightweight skeleton instead of a lone pulsing logo
    return (
      <>
        {seo}
        <div className="h-screen w-screen flex bg-background p-8 gap-8">
          <div className="flex-1 bg-foreground/5 animate-pulse" />
          <div className="w-[28rem] bg-foreground/5 animate-pulse" />
        </div>
      </>
    );
  }

  const catConfig = CATEGORIES[listing.category];

  return (
    <>
      {seo}
      <div className="h-screen w-screen flex flex-col overflow-hidden" style={{ backgroundColor: catConfig.pageBg }}>
        {/* Progress bar — resets each rotation */}
        <div className="h-1.5 bg-foreground/5 shrink-0">
          <div
            className="h-full transition-none"
            style={{
              backgroundColor: `hsl(var(--primary))`,
              animation: `progress ${ROTATE_INTERVAL}ms linear infinite`,
            }}
          />
        </div>

        {/* Main content — listing card (left) + comments (right) */}
        <div className="flex-1 flex overflow-hidden">
          <div className="flex-1 flex items-center justify-center p-10">
            <div
              className={`bg-card border-2 ${catConfig.borderColor} p-10 max-w-5xl w-full max-h-full overflow-hidden flex flex-col ${catConfig.cardShadow}`}
            >
              {/* Category badge + timestamp */}
              <div className="flex items-center gap-3 mb-6">
                <Badge className={`${catConfig.tagColor} cursor-default text-lg px-4 py-1`}>
                  {CATEGORY_LABELS[listing.category]}
                </Badge>
                <span className="text-lg text-muted-foreground">
                  {formatDateTimeHonduras(listing.createdAt)}
                  {listing.authorName ? ` by ${listing.authorName}` : ""}
                </span>
              </div>

              <h1 className="text-5xl font-bold mb-6 text-foreground leading-tight">{listing.name}</h1>
              <p className="text-3xl text-muted-foreground mb-8">{listing.shortDescription}</p>

              {listing.longDescription && (
                <div className="text-2xl text-muted-foreground mb-8 line-clamp-4 leading-relaxed overflow-hidden">
                  <Markdown>{listing.longDescription}</Markdown>
                </div>
              )}

              {/* Price in sats + USD */}
              {listing.basePriceUSD && (
                <div className="text-3xl mb-6">
                  <span className={`font-mono font-semibold ${catConfig.iconColor}`}>
                    {formatSats(listing.priceSats || calculateSats(listing.basePriceUSD))} sats
                  </span>
                  <span className="ml-3 text-muted-foreground">(~${formatUSD(listing.basePriceUSD)})</span>
                </div>
              )}

              {/* Event date + time */}
              {listing.category === "events" && listing.eventDate && (
                <div className="flex items-center gap-3 text-2xl mb-6">
                  <span className="bg-[#79c93c] text-white text-xl font-bold px-3 py-1">
                    {formatNextEventDate(listing)}
                  </span>
                  {listing.eventTime && (
                    <span className="flex items-center gap-2 text-muted-foreground">
                      <Clock className="h-6 w-6" />
                      {formatEventTime(listing.eventTime)}
                    </span>
                  )}
                </div>
              )}

              {listing.location && (
                <div className="flex items-center gap-3 text-2xl text-muted-foreground mb-6">
                  <MapPin className="h-6 w-6" />
                  <span>{listing.location}</span>
                </div>
              )}

              {/* Tags */}
              {listing.tags.length > 0 && (
                <div className="flex flex-wrap gap-2 mb-6">
                  {listing.tags.map((t) => (
                    <span key={t} className={`text-lg px-3 py-1 rounded-full ${catConfig.tagColor}`}>
                      {t}
                    </span>
                  ))}
                </div>
              )}

              {/* Engagement bar */}
              <div className="mt-auto flex items-center gap-6 pt-6 border-t border-foreground/10 text-2xl text-muted-foreground">
                <span className={`flex items-center gap-2 ${catConfig.thumbColor}`}>
                  <ThumbsUp className="h-6 w-6" />
                  {engagement?.thumbs.get(listing.id) ?? 0}
                </span>
                <span className="flex items-center gap-2">
                  <MessageCircle className="h-6 w-6" />
                  {engagement?.comments.get(listing.id) ?? 0}
                </span>
                <div className="flex-1" />
                {listing.website && <Globe className="h-6 w-6" />}
                {listing.email && <Mail className="h-6 w-6" />}
                {listing.instagram && <Instagram className="h-6 w-6" />}
              </div>
            </div>
          </div>

          {/* Comments panel */}
          <div className="w-[30rem] bg-card border-l border-foreground/10 flex flex-col">
            <div className="px-8 py-5 border-b border-foreground/10">
              <h3 className="text-2xl font-semibold flex items-center gap-3">
                <MessageCircle className="h-7 w-7" />
                Comments
              </h3>
            </div>
            <div className="flex-1 overflow-y-auto px-8 py-6 space-y-6">
              {/* Pinned call-to-action, styled like a comment */}
              <div className="border-b border-foreground/10 pb-5">
                <div className="flex items-center gap-3 mb-2">
                  <span className="text-xl font-semibold">.Place</span>
                  <span className="text-base text-muted-foreground">pinned</span>
                </div>
                <div className="flex items-start gap-4">
                  <img src={QR_SRC} alt="QR code to open prospera.place" className="h-28 w-28 shrink-0" />
                  <p className="text-xl text-foreground leading-snug">
                    Test Prospera.place! Place your note and give feedback
                  </p>
                </div>
              </div>
              <TVComments listingId={listing.id} />
            </div>
          </div>
        </div>

        {/* Dot indicators — hidden until the pointer nears the bottom edge */}
        <div
          className={`flex items-center justify-center gap-3 py-3 bg-card border-t border-foreground/10 transition-opacity duration-300 ${
            showDots ? "opacity-100" : "opacity-0 pointer-events-none"
          }`}
          role="tablist"
          aria-label="Listing navigation"
        >
          {topListings.map((l, i) => (
            <button
              key={l.id}
              onClick={() => setCurrentIndex(i)}
              role="tab"
              aria-selected={i === currentIndex}
              aria-label={`Show listing ${i + 1} of ${topListings.length}`}
              className={`w-3 h-3 rounded-full transition-colors ${
                i === currentIndex ? catConfig.dotColor : "bg-foreground/20"
              }`}
            >
              <span className="sr-only">Listing {i + 1}</span>
            </button>
          ))}
        </div>

        <style>{`
          @keyframes progress {
            from { width: 0%; }
            to { width: 100%; }
          }
        `}</style>
      </div>
    </>
  );
}

/** Renders a list of comments for the TV comments panel */
function TVComments({ listingId }: { listingId: string }) {
  const { data: comments } = useListingComments(listingId);

  if (!comments || comments.length === 0) {
    return <p className="text-xl text-muted-foreground italic">No comments yet</p>;
  }

  return (
    <>
      {comments.map((c: any) => (
        <div key={c.id} className="border-b border-foreground/5 pb-4">
          <div className="flex items-center gap-3 mb-1">
            <span className="text-xl font-semibold">{c.author}</span>
            <span className="text-base text-muted-foreground">{formatDateTimeHonduras(c.created_at)}</span>
          </div>
          <p className="text-xl text-muted-foreground">{c.content}</p>
        </div>
      ))}
    </>
  );
}
