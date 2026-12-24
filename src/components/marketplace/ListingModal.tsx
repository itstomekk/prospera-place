/**
 * ListingModal.tsx — Full-view modal for a single listing.
 *
 * Shows complete listing details, comments, thumb toggle, and share.
 * Supports keyboard navigation (←/→/Esc) and swipe on mobile.
 * Tags are displayed in a row above the actions bar.
 * RSVP / Apply / contact links are icon-sized in the actions bar.
 */

import { useState, useEffect, useCallback, useRef } from "react";
import { Listing, CATEGORY_LABELS, GOODS_CONDITION_LABELS, SERVICE_MODE_LABELS, RATE_UNIT_LABELS, JOB_TYPE_LABELS, WORK_MODE_LABELS, ListingCategory } from "@/types/listing";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Bitcoin, Globe, Instagram, Phone, MapPin, Calendar, ExternalLink, MessageCircle, Mail, Clock, ThumbsUp, Share2, X, ChevronLeft, ChevronRight, Pencil } from "lucide-react";
import { formatSats, formatUSD, formatDateTimeHonduras } from "@/lib/formatters";
import { CommentSection } from "./CommentSection";
import { toggleThumb } from "@/lib/thumbsUp";
import { useToast } from "@/hooks/use-toast";
import { Markdown } from "@/components/Markdown";
import { CATEGORIES, calculateSats, MODAL_SHADOW_STYLE } from "@/config/categories";
import { formatNextEventDate, getRecurrenceLabel, formatEventTime } from "@/lib/eventDateUtils";
import { ScrollArea } from "@/components/ui/scroll-area";
import { motion, AnimatePresence } from "framer-motion";
import { markListingAsSeen, updateLastActivity } from "@/hooks/useNewActivity";
import { useAuth } from "@/contexts/AuthContext";
import { useBodyScrollLock } from "@/hooks/useBodyScrollLock";
import { useQueryClient } from "@tanstack/react-query";
import { useListingCounts } from "@/hooks/useListingCounts";
import { SEOHead } from "@/components/SEOHead";
import { SITE_URL } from "@/lib/site";

/** Build a JSON-LD object for a listing based on its category. */
function buildListingJsonLd(listing: Listing, url: string, image?: string): Record<string, unknown> {
  const base: Record<string, unknown> = {
    "@context": "https://schema.org",
    name: listing.name,
    description: listing.shortDescription,
    url,
  };
  if (image) base.image = image;
  switch (listing.category) {
    case "events":
      return {
        ...base,
        "@type": "Event",
        startDate: listing.eventDate || undefined,
        location: listing.location ? { "@type": "Place", name: listing.location } : undefined,
        organizer: listing.eventHost ? { "@type": "Organization", name: listing.eventHost } : undefined,
      };
    case "jobs":
      return {
        ...base,
        "@type": "JobPosting",
        title: listing.name,
        datePosted: listing.createdAt,
        employmentType: listing.jobType || undefined,
      };
    case "goods":
      return {
        ...base,
        "@type": "Product",
        offers: listing.basePriceUSD
          ? { "@type": "Offer", price: listing.basePriceUSD, priceCurrency: "USD" }
          : undefined,
      };
    case "services":
      return {
        ...base,
        "@type": "Service",
        provider: listing.authorName ? { "@type": "Organization", name: listing.authorName } : undefined,
      };
    case "forum":
    case "announcements":
    default:
      return { ...base, "@type": "DiscussionForumPosting" };
  }
}

interface ListingModalProps {
  listing: Listing;
  allListings: Listing[];
  onClose: () => void;
  onNavigate: (listingId: string) => void;
  onTagClick?: (tag: string) => void;
  onEditListing?: (listing: Listing) => void;
  prefersReducedMotion?: boolean;
}

/** Strip spaces/dashes/parens from phone numbers for tel: links */
const normalizePhoneNumber = (phone: string): string => {
  return phone.replace(/[\s\-\(\)]/g, "");
};

export function ListingModal({ listing, allListings, onClose, onNavigate, onTagClick, onEditListing, prefersReducedMotion }: ListingModalProps) {
  const { toast } = useToast();
  const { user, isVerified, setShowVerificationPrompt, isSuperUser } = useAuth();
  const queryClient = useQueryClient();
  const counts = useListingCounts();

  // Engagement counts for this listing
  const thumbs = counts.thumbsCountById.get(listing.id) ?? 0;
  const hasThumbed = counts.userThumbedIds.has(listing.id);
  const commentCount = counts.commentCountById.get(listing.id) ?? 0;

  const catConfig = CATEGORIES[listing.category];

  // Allow editing own listings within 60 minutes of creation
  const canEdit = user && listing.userId === user.id && 
    (Date.now() - new Date(listing.createdAt).getTime()) < 60 * 60 * 1000;

  // Prev/next for keyboard and swipe navigation
  const currentIndex = allListings.findIndex(l => l.id === listing.id);
  const prevListing = currentIndex > 0 ? allListings[currentIndex - 1] : null;
  const nextListing = currentIndex < allListings.length - 1 ? allListings[currentIndex + 1] : null;

  useBodyScrollLock();

  // --- Touch swipe for mobile navigation ---
  const touchStartX = useRef<number | null>(null);
  const touchStartY = useRef<number | null>(null);

  const handleTouchStart = useCallback((e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
    touchStartY.current = e.touches[0].clientY;
  }, []);

  const handleTouchEnd = useCallback((e: React.TouchEvent) => {
    if (touchStartX.current === null || touchStartY.current === null) return;
    const dx = e.changedTouches[0].clientX - touchStartX.current;
    const dy = e.changedTouches[0].clientY - touchStartY.current;
    // Only count as swipe if horizontal > 60px and dominant axis
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      if (dx > 0 && prevListing) onNavigate(prevListing.id);
      else if (dx < 0 && nextListing) onNavigate(nextListing.id);
    }
    touchStartX.current = null;
    touchStartY.current = null;
  }, [prevListing, nextListing, onNavigate]);

  // --- Keyboard navigation (Esc / ← / →) ---
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowLeft' && prevListing) onNavigate(prevListing.id);
      else if (e.key === 'ArrowRight' && nextListing) onNavigate(nextListing.id);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, onNavigate, prevListing, nextListing]);

  // Mark listing as seen when modal opens
  useEffect(() => {
    markListingAsSeen(listing.id);
  }, [listing.id]);

  /** Toggle thumb — requires verified user. Superusers can stack multiple thumbs. */
  const handleThumbUp = async () => {
    if (!isVerified) {
      setShowVerificationPrompt(true);
      return;
    }
    await toggleThumb(listing.id, user!.id, isSuperUser);
    updateLastActivity(listing.id);
    queryClient.invalidateQueries({ queryKey: ["listing-counts"] });
    toast({ description: isSuperUser ? "Thumbs up added!" : hasThumbed ? "Like removed" : "Liked!" });
  };

  /** Copy listing URL to clipboard */
  const handleShare = async () => {
    const url = `${window.location.origin}/listing/${listing.id}`;
    await navigator.clipboard.writeText(url);
    toast({ description: "Copied to clipboard!" });
  };

  /** Render price in sats + USD */
  const renderPrice = () => {
    if (listing.basePriceUSD) {
      const sats = listing.priceSats || calculateSats(listing.basePriceUSD);
      return (
        <div className="text-base">
          <span className={`font-mono font-semibold ${catConfig.iconColor}`}>
            {formatSats(sats)} sats
          </span>
          <span className="ml-1 text-muted-foreground">
            (~${formatUSD(listing.basePriceUSD)})
          </span>
        </div>
      );
    }
    return null;
  };

  /** Close modal when clicking the backdrop */
  const handleBackdropClick = useCallback((e: React.MouseEvent) => {
    if (e.target === e.currentTarget) onClose();
  }, [onClose]);

  // Canonical and share link use the site's public address (SITE_URL in wrangler.toml), never a preview origin.
  const listingUrl = `${SITE_URL}/listing/${listing.id}`;
  // Plain-text description: strip markdown syntax, collapse whitespace, ~155 chars.
  const rawText = listing.longDescription || listing.shortDescription || "";
  const listingDescription = rawText
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ") // images
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1") // links keep their label
    .replace(/[#>*_`~-]/g, " ") // heading/emphasis/list markers
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 155);
  const listingTitle = `${listing.name} | .Place Próspera`;

  // Extract first image URL from short/long description for OG preview.
  const IMG_RE = /(https?:\/\/[^\s]+\.(?:jpg|jpeg|png|gif|webp|svg)(?:\?[^\s]*)?)/i;
  const ogImage =
    (listing.shortDescription?.match(IMG_RE)?.[1]) ||
    (listing.longDescription?.match(IMG_RE)?.[1]) ||
    undefined;

  return (
    <AnimatePresence>
      {/* Per-listing SEO: title, meta description, og tags, JSON-LD.
          Restored automatically when the modal unmounts. */}
      <SEOHead
        title={listingTitle}
        description={listingDescription}
        canonical={listingUrl}
        rawTitle
        image={ogImage}
        jsonLd={buildListingJsonLd(listing, listingUrl, ogImage)}
      />
      <motion.div
        className="fixed inset-0 z-50 flex flex-col items-center justify-center p-4 sm:p-6 md:p-8"
        initial={prefersReducedMotion ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={prefersReducedMotion ? undefined : { opacity: 0 }}
        transition={{ duration: 0.2 }}
      >
        {/* Backdrop with category-tinted blur */}
        <motion.div
          className="absolute inset-0 backdrop-blur-sm"
          style={{ backgroundColor: catConfig.modalBackdrop }}
          onClick={handleBackdropClick}
          initial={prefersReducedMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={prefersReducedMotion ? undefined : { opacity: 0 }}
        />

        {/* Card container */}
        <motion.div
          className="relative bg-card border-[3px] border-foreground w-full max-w-2xl max-h-[80vh] flex flex-col z-10"
          style={MODAL_SHADOW_STYLE}
          initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.95, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.95, y: 20 }}
          transition={{ duration: 0.2, ease: "easeOut" }}
          onClick={(e) => e.stopPropagation()}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        >
          {/* Top-right controls: Edit + Close */}
          <div className="absolute top-1 right-1 z-10 flex items-center gap-1">
            {canEdit && onEditListing && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => { onEditListing(listing); onClose(); }}
                className="h-6 px-2 text-xs opacity-60 hover:opacity-100"
              >
                <Pencil className="h-3 w-3 mr-1" />
                Edit
              </Button>
            )}
            <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close" className="h-6 w-6 opacity-60 hover:opacity-100">
              <X className="h-3 w-3" />
            </Button>
          </div>

          <ScrollArea className="flex-1">
            <div className="p-6">
              {/* Category badge + BTC badge + timestamp */}
              <div className="flex items-center justify-between gap-2 mb-4">
                <div className="flex items-center gap-2 flex-wrap">
                  <Badge className={`${catConfig.tagColor} cursor-default`}>
                    {CATEGORY_LABELS[listing.category]}
                  </Badge>
                  {listing.acceptsBTC && (
                    <Badge variant="outline" className="flex items-center gap-1 border-yellow-500/50 text-yellow-500">
                      <Bitcoin className="h-3 w-3" />
                      BTC
                    </Badge>
                  )}
                </div>
                {/* Date + author. Allow wrapping so long author names don't overflow the modal. */}
                <div className="flex items-start gap-1 text-xs text-muted-foreground pr-4 min-w-0">
                  <Clock className="h-3 w-3 flex-shrink-0 mt-0.5" />
                  <span className="break-words text-right">
                    {formatDateTimeHonduras(listing.createdAt)}{listing.authorName ? ` by ${listing.authorName}` : ""}
                  </span>
                </div>
              </div>

              {/* Title */}
              <h2 className="text-2xl font-bold mb-4">{listing.name}</h2>

              <div className="space-y-4">
                {/* Short + long description */}
                <div className="text-muted-foreground"><Markdown>{listing.shortDescription}</Markdown></div>

                {listing.longDescription && (
                  <div className="text-sm text-muted-foreground">
                    <Markdown>{listing.longDescription}</Markdown>
                  </div>
                )}

                {/* Location (non-events only — events show it in their detail grid) */}
                {listing.location && listing.category !== "events" && (
                  <div className="flex items-center gap-2 text-sm">
                    <MapPin className="h-4 w-4 text-muted-foreground" />
                    <span>{listing.location}</span>
                  </div>
                )}

                {/* Date/author already shown in header — no duplicate "Posted X ago" */}

                {/* Price */}
                {listing.basePriceUSD && (
                  <div className="pt-2 border-t border-border">
                    {renderPrice()}
                  </div>
                )}

                {/* --- Category-specific detail grids --- */}

                {listing.category === "goods" && (listing.goodsCondition || listing.unitLabel || listing.shippingOptions) && (
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                    {listing.goodsCondition && <div><strong>Condition:</strong> {GOODS_CONDITION_LABELS[listing.goodsCondition]}</div>}
                    {listing.unitLabel && <div><strong>Unit:</strong> {listing.unitLabel}</div>}
                    {listing.shippingOptions && <div className="col-span-2"><strong>Shipping:</strong> {listing.shippingOptions}</div>}
                  </div>
                )}

                {listing.category === "services" && (listing.serviceType || listing.serviceMode || listing.rateUnit || listing.minEngagementHours) && (
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                    {listing.serviceType && <div><strong>Type:</strong> {listing.serviceType}</div>}
                    {listing.serviceMode && <div><strong>Mode:</strong> {SERVICE_MODE_LABELS[listing.serviceMode]}</div>}
                    {listing.rateUnit && <div><strong>Rate:</strong> {RATE_UNIT_LABELS[listing.rateUnit]}</div>}
                    {listing.minEngagementHours && <div><strong>Min Engagement:</strong> {listing.minEngagementHours} hours</div>}
                  </div>
                )}

                {listing.category === "events" && (
                  <div className="text-sm">
                    <div className="grid grid-cols-2 gap-x-4 gap-y-1">
                      {listing.eventDate && (
                        <div className="flex items-center gap-2">
                          <Calendar className="h-4 w-4 text-yellow-600 flex-shrink-0" />
                          <span><strong>Date:</strong> {formatNextEventDate(listing)}</span>
                        </div>
                      )}
                      {listing.eventTime && (
                        <div><strong>Time:</strong> {formatEventTime(listing.eventTime)}{listing.eventEndTime ? ` – ${formatEventTime(listing.eventEndTime)}` : ''}</div>
                      )}
                      {listing.isRecurring && listing.recurringPattern && (
                        <div className="text-muted-foreground">({getRecurrenceLabel(listing.recurringPattern)})</div>
                      )}
                      {listing.eventHost && <div><strong>Host:</strong> {listing.eventHost}</div>}
                      {listing.location && (
                        <div className="flex items-center gap-2 col-span-2">
                          <MapPin className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                          <span>{listing.location}</span>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Announcements "More Info" moved to icons row below */}

                {listing.category === "jobs" && (listing.jobType || listing.workMode || listing.salaryRangeUSDMin || listing.applicationDeadline) && (
                  <div className="text-sm">
                    <div className="grid grid-cols-2 gap-x-4 gap-y-1">
                      {listing.jobType && <div><strong>Type:</strong> {JOB_TYPE_LABELS[listing.jobType]}</div>}
                      {listing.workMode && <div><strong>Work Mode:</strong> {WORK_MODE_LABELS[listing.workMode]}</div>}
                      {listing.salaryRangeUSDMin && listing.salaryRangeUSDMax && (
                        <div><strong>Salary:</strong> ${listing.salaryRangeUSDMin.toLocaleString()} - ${listing.salaryRangeUSDMax.toLocaleString()}</div>
                      )}
                      {listing.applicationDeadline && (
                        <div><strong>Deadline:</strong> {new Date(listing.applicationDeadline).toLocaleDateString()}</div>
                      )}
                    </div>
                  </div>
                )}

                {/* Tags row — above the actions bar */}
                {listing.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-4">
                    {listing.tags.map((tag) => (
                      <button
                        key={tag}
                        onClick={() => { if (onTagClick) { onTagClick(tag); onClose(); } }}
                        className={`text-xs px-2 py-0.5 rounded-full ${catConfig.tagColor} hover:opacity-80 transition-opacity cursor-pointer`}
                      >
                        {tag}
                      </button>
                    ))}
                  </div>
                )}

                {/* Actions bar — likes, comments, share, RSVP/Apply, contact icons */}
                <div className="flex items-center gap-3 pt-4 border-t border-border">
                  {/* Thumb */}
                  <button
                    onClick={handleThumbUp}
                    aria-label="Like this listing"
                    className={`flex items-center gap-1 text-sm transition-colors ${
                      hasThumbed ? catConfig.activeText : `text-muted-foreground ${catConfig.hoverText}`
                    }`}
                  >
                    <ThumbsUp className={`h-4 w-4 ${hasThumbed ? "fill-current" : ""}`} />
                    {thumbs > 0 && <span>{thumbs}</span>}
                  </button>

                  {/* Comment count */}
                  <span className="flex items-center gap-1 text-sm text-muted-foreground" aria-label="View comments">
                    <MessageCircle className="h-4 w-4" />
                    {commentCount}
                  </span>

                  {/* Share */}
                  <button
                    onClick={handleShare}
                    aria-label="Share this listing"
                    className={`flex items-center gap-1 text-sm text-muted-foreground ${catConfig.hoverText} transition-colors`}
                  >
                    <Share2 className="h-4 w-4" />
                  </button>

                  {/* Spacer pushes contact/CTA icons to the right */}
                  <div className="flex-1" />

                  {/* CTA links (RSVP / Apply / More Info) — icon-only */}
                  {listing.ctaLink && (
                    <a href={listing.ctaLink} target="_blank" rel="noopener noreferrer"
                      aria-label="Visit external link"
                      className={`text-muted-foreground ${catConfig.hoverText} transition-colors`}
                      title={listing.category === "events" ? "RSVP" : listing.category === "jobs" ? "Apply" : "More Info"}>
                      <ExternalLink className="h-4 w-4" />
                    </a>
                  )}

                  {/* Contact icons — compact, icon-only */}
                  {listing.website && (
                    <a href={listing.website} target="_blank" rel="noopener noreferrer" aria-label="Visit external link" className={`text-muted-foreground ${catConfig.hoverText} transition-colors`} title="Website">
                      <Globe className="h-4 w-4" />
                    </a>
                  )}
                  {listing.email && (
                    <a href={`mailto:${listing.email}`} aria-label="Send email" className={`text-muted-foreground ${catConfig.hoverText} transition-colors`} title="Email">
                      <Mail className="h-4 w-4" />
                    </a>
                  )}
                  {listing.phoneNumber && (
                    <a href={`tel:${listing.phoneNumber}`} aria-label="Call phone number" className={`text-muted-foreground ${catConfig.hoverText} transition-colors`} title="Call">
                      <Phone className="h-4 w-4" />
                    </a>
                  )}
                  {listing.instagram && (
                    <a href={`https://instagram.com/${listing.instagram.replace("@", "")}`} target="_blank" rel="noopener noreferrer" aria-label="Visit Instagram profile" className={`text-muted-foreground ${catConfig.hoverText} transition-colors`} title="Instagram">
                      <Instagram className="h-4 w-4" />
                    </a>
                  )}
                </div>

                {/* Comments section */}
                <CommentSection listingId={listing.id} />
              </div>
            </div>
          </ScrollArea>
        </motion.div>

        {/* Navigation arrows below the card */}
        <div className="flex items-center justify-between w-full max-w-2xl mt-4 z-10 px-4">
          <div className="flex-1">
            {prevListing && (
              <button
                onClick={() => onNavigate(prevListing.id)}
                className="flex items-center gap-2 text-white/70 hover:text-white transition-colors text-left"
              >
                <ChevronLeft className="h-5 w-5 flex-shrink-0" />
                <span className="text-sm font-medium max-w-64 line-clamp-1">{prevListing.name}</span>
              </button>
            )}
          </div>
          <div className="flex-1 flex justify-end">
            {nextListing && (
              <button
                onClick={() => onNavigate(nextListing.id)}
                className="flex items-center gap-2 text-white/70 hover:text-white transition-colors text-right"
              >
                <span className="text-sm font-medium max-w-64 line-clamp-1">{nextListing.name}</span>
                <ChevronRight className="h-5 w-5 flex-shrink-0" />
              </button>
            )}
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}