/**
 * ListingRow.tsx — Row layout for a listing in list view.
 * Supports accordion-style expansion to show full details inline.
 */

import { memo, useState } from "react";
import { Listing, CATEGORY_LABELS, GOODS_CONDITION_LABELS, SERVICE_MODE_LABELS, JOB_TYPE_LABELS, WORK_MODE_LABELS, RATE_UNIT_LABELS } from "@/types/listing";
import { ThumbsUp, MessageCircle, MapPin, Calendar, Globe, Instagram, Phone, Mail, ExternalLink, Share2 } from "lucide-react";
import { formatSats, formatUSD } from "@/lib/formatters";
import { toggleThumb } from "@/lib/thumbsUp";
import { CATEGORIES, calculateSats } from "@/config/categories";
import { formatNextEventDate, getRecurrenceLabel, formatEventTime } from "@/lib/eventDateUtils";
import { useAuth } from "@/contexts/AuthContext";
import { useQueryClient } from "@tanstack/react-query";
import { updateLastActivity, markListingAsSeen } from "@/hooks/useNewActivity";
import { format } from "date-fns";
import { Markdown } from "@/components/Markdown";
import { CommentSection } from "./CommentSection";
import { useToast } from "@/hooks/use-toast";
import { ListingCategory } from "@/types/listing";


interface ListingRowProps {
  listing: Listing;
  onClick?: () => void;
  thumbsCount?: number;
  commentCount?: number;
  hasThumbed?: boolean;
  hasNewActivity?: boolean;
  isExpanded?: boolean;
  categoryFilter?: ListingCategory | "all";
  onTagClick?: (tag: string) => void;
}

export const ListingRow = memo(function ListingRow({
  listing,
  onClick,
  thumbsCount = 0,
  commentCount = 0,
  hasThumbed = false,
  hasNewActivity = false,
  isExpanded = false,
  categoryFilter = "all",
  onTagClick,
}: ListingRowProps) {
  const [isHovered, setIsHovered] = useState(false);
  const { isVerified, setShowVerificationPrompt, user, isSuperUser } = useAuth();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const catConfig = CATEGORIES[listing.category];

  

  const handleThumbUp = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!isVerified) {
      setShowVerificationPrompt(true);
      return;
    }
    // Superusers can stack thumbs (multiple per listing)
    await toggleThumb(listing.id, user!.id, isSuperUser);
    updateLastActivity(listing.id);
    queryClient.invalidateQueries({ queryKey: ["listing-counts"] });
  };

  const handleShare = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const url = `${window.location.origin}/listing/${listing.id}`;
    await navigator.clipboard.writeText(url);
    toast({ description: "Copied to clipboard!" });
  };

  // Format date without year
  const postedDate = format(new Date(listing.createdAt), "MMM d");

  const getMetaInfo = () => {
    switch (listing.category) {
      case "goods":
        if (listing.basePriceUSD) {
          const sats = listing.priceSats || calculateSats(listing.basePriceUSD);
          return `${formatSats(sats)} sats (~$${formatUSD(listing.basePriceUSD)})`;
        }
        return listing.goodsCondition ? GOODS_CONDITION_LABELS[listing.goodsCondition] : "";
      case "services":
        return [listing.serviceType, listing.serviceMode ? SERVICE_MODE_LABELS[listing.serviceMode] : null].filter(Boolean).join(" · ");
      case "events":
        return listing.eventDate ? formatNextEventDate(listing) : "";
      case "jobs":
        return [listing.jobType ? JOB_TYPE_LABELS[listing.jobType] : null, listing.workMode ? WORK_MODE_LABELS[listing.workMode] : null].filter(Boolean).join(" · ");
      default:
        return "";
    }
  };

  // Mark as seen when expanded
  if (isExpanded) {
    markListingAsSeen(listing.id);
  }

  return (
    <div className={`border-b border-foreground/10 ${isExpanded ? `${catConfig.borderColor} border-l-2` : ""}`}>
      {/* Collapsed row */}
      <div
        className={`flex items-center gap-2 px-3 py-2 cursor-pointer transition-all duration-150 ${
          isHovered || isExpanded ? `bg-tile-hover ${catConfig.borderColor} border-l-2` : "border-l-2 border-l-transparent"
        }`}
        onClick={onClick}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
      >
        {/* Activity dot */}
        {hasNewActivity && (
          <div className={`w-2 h-2 ${catConfig.dotColor} animate-pulse flex-shrink-0`} />
        )}

        {/* Rotating » indicator */}
        <span
          className={`${catConfig.iconColor} text-lg leading-none flex-shrink-0 transition-transform duration-150 inline-block ${
            isExpanded ? "rotate-90" : ""
          }`}
        >
          &raquo;
        </span>

        {/* Category tag (only in "all" view) */}
        {categoryFilter === "all" && (
          <span className={`text-[10px] px-1.5 py-0.5 ${catConfig.tagColor} flex-shrink-0`}>
            {CATEGORY_LABELS[listing.category]}
          </span>
        )}

        {/* Title — truncates on small screens to prevent overflow */}
        <span className="text-sm font-semibold truncate min-w-0 max-w-[40%] sm:max-w-none sm:flex-shrink-0 sm:whitespace-nowrap">
          {listing.name}
        </span>

        {/* Short description + inline tags */}
        <span className="text-xs text-muted-foreground truncate min-w-0 flex-1">
          {listing.shortDescription}
          {listing.tags.length > 0 && (
            <span className="ml-1.5 opacity-60">
              {listing.tags.map(t => `#${t}`).join(" ")}
            </span>
          )}
        </span>

        {/* Event date with green badge (like cards) */}
        {listing.category === "events" && listing.eventDate && (
          <span className="bg-[#79c93c] text-white text-[10px] font-bold px-1.5 py-0.5 flex-shrink-0 whitespace-nowrap">
            {getMetaInfo()}
          </span>
        )}

        {/* Meta info for non-events */}
        {listing.category !== "events" && (
          <span className="text-xs text-muted-foreground truncate hidden md:block flex-shrink-0 max-w-[160px]">
            {getMetaInfo()}
          </span>
        )}

        {/* Engagement + contact icons */}
        <div className="flex items-center gap-2 flex-shrink-0 text-muted-foreground text-xs">
          <button
            onClick={handleThumbUp}
            className={`flex items-center gap-0.5 hover:opacity-80 transition-opacity ${catConfig.thumbColor} group/thumb`}
          >
            <ThumbsUp className={`h-3 w-3 ${hasThumbed ? "fill-current" : ""} transition-transform group-hover/thumb:scale-[1.2]`} />
            {thumbsCount > 0 && thumbsCount}
          </button>
          {(listing.category === "forum" || commentCount > 0) && (
            <span className="flex items-center gap-0.5">
              <MessageCircle className="h-3 w-3" />
              {commentCount > 0 && commentCount}
            </span>
          )}
          {listing.website && (
            <a href={listing.website} target="_blank" rel="noopener noreferrer" className={`${catConfig.hoverText} transition-colors`} title="Website" onClick={e => e.stopPropagation()}>
              <Globe className="h-3 w-3" />
            </a>
          )}
          {listing.email && (
            <a href={`mailto:${listing.email}`} className={`${catConfig.hoverText} transition-colors`} title="Email" onClick={e => e.stopPropagation()}>
              <Mail className="h-3 w-3" />
            </a>
          )}
          {listing.instagram && (
            <a href={`https://instagram.com/${listing.instagram.replace("@", "")}`} target="_blank" rel="noopener noreferrer" className={`${catConfig.hoverText} transition-colors`} title="Instagram" onClick={e => e.stopPropagation()}>
              <Instagram className="h-3 w-3" />
            </a>
          )}
        </div>

        {/* Date posted - last element */}
        <span className="text-[10px] text-muted-foreground flex-shrink-0 hidden sm:block">
          {postedDate}
        </span>
      </div>

      {/* Expanded details - split into two columns: details left, comments right */}
      {isExpanded && (
        <div className="px-4 py-4 bg-card border-t border-foreground/10">
          <div className="flex flex-col lg:flex-row gap-6">
            {/* Left: Details */}
            <div className="flex-1 min-w-0 space-y-4">

              <p className="text-sm text-muted-foreground">{listing.shortDescription}</p>

              {listing.longDescription && (
                <div className="text-sm text-muted-foreground">
                  <Markdown>{listing.longDescription}</Markdown>
                </div>
              )}

              {/* Location (non-events) — same position as the modal */}
              {listing.location && listing.category !== "events" && (
                <div className="flex items-center gap-2 text-sm">
                  <MapPin className="h-4 w-4 text-muted-foreground" />
                  <span>{listing.location}</span>
                </div>
              )}

              {/* Price */}
              {listing.basePriceUSD && (
                <div className="text-base pt-2 border-t border-border">
                  <span className={`font-mono font-semibold ${catConfig.iconColor}`}>
                    {formatSats(listing.priceSats || calculateSats(listing.basePriceUSD))} sats
                  </span>
                  <span className="ml-1 text-muted-foreground">
                    (~${formatUSD(listing.basePriceUSD)})
                  </span>
                </div>
              )}

              {/* Category-specific details */}
              {listing.category === "goods" && (listing.goodsCondition || listing.unitLabel || listing.shippingOptions) && (
                <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                  {listing.goodsCondition && <div><strong>Condition:</strong> {GOODS_CONDITION_LABELS[listing.goodsCondition]}</div>}
                  {listing.unitLabel && <div><strong>Unit:</strong> {listing.unitLabel}</div>}
                  {listing.shippingOptions && <div className="col-span-2"><strong>Shipping:</strong> {listing.shippingOptions}</div>}
                </div>
              )}

              {listing.category === "services" && (listing.serviceType || listing.serviceMode || listing.rateUnit) && (
                <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                  {listing.serviceType && <div><strong>Type:</strong> {listing.serviceType}</div>}
                  {listing.serviceMode && <div><strong>Mode:</strong> {SERVICE_MODE_LABELS[listing.serviceMode]}</div>}
                  {listing.rateUnit && <div><strong>Rate:</strong> {RATE_UNIT_LABELS[listing.rateUnit]}</div>}
                  {listing.minEngagementHours && <div><strong>Min Engagement:</strong> {listing.minEngagementHours}h</div>}
                </div>
              )}

              {listing.category === "events" && (
                <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                  {listing.eventDate && (
                    <div className="flex items-center gap-2">
                      <Calendar className="h-4 w-4 text-[#79c93c] flex-shrink-0" />
                      <span><strong>Date:</strong> {formatNextEventDate(listing)}</span>
                    </div>
                  )}
                  {listing.eventTime && <div><strong>Time:</strong> {formatEventTime(listing.eventTime)}{listing.eventEndTime ? ` – ${formatEventTime(listing.eventEndTime)}` : ''}</div>}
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
              )}

              {listing.category === "jobs" && (listing.jobType || listing.workMode || listing.salaryRangeUSDMin) && (
                <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                  {listing.jobType && <div><strong>Type:</strong> {JOB_TYPE_LABELS[listing.jobType]}</div>}
                  {listing.workMode && <div><strong>Work Mode:</strong> {WORK_MODE_LABELS[listing.workMode]}</div>}
                  {listing.salaryRangeUSDMin && listing.salaryRangeUSDMax && (
                    <div><strong>Salary:</strong> ${listing.salaryRangeUSDMin.toLocaleString()} - ${listing.salaryRangeUSDMax.toLocaleString()}</div>
                  )}
                  {listing.applicationDeadline && (
                    <div><strong>Deadline:</strong> {new Date(listing.applicationDeadline).toLocaleDateString()}</div>
                  )}
                </div>
              )}

              {/* Tags above actions */}
              {listing.tags.length > 0 && (
                <div className="flex flex-wrap gap-1 pt-4">
                  {listing.tags.map((tag) => (
                    <button
                      key={tag}
                      onClick={() => onTagClick?.(tag)}
                      className={`text-xs px-2 py-0.5 rounded-full ${catConfig.tagColor} hover:opacity-80 transition-opacity cursor-pointer`}
                    >
                      {tag}
                    </button>
                  ))}
                </div>
              )}

              {/* Actions bar — identical order to the modal:
                  thumb · comments · share · CTA + contact icons */}
              <div className="flex items-center gap-3 pt-4 border-t border-border">
                <button
                  onClick={(e) => { e.stopPropagation(); handleThumbUp(e); }}
                  className={`flex items-center gap-1 text-sm transition-colors ${
                    hasThumbed ? catConfig.activeText : `text-muted-foreground ${catConfig.hoverText}`
                  }`}
                >
                  <ThumbsUp className={`h-4 w-4 ${hasThumbed ? "fill-current" : ""}`} />
                  {thumbsCount > 0 && <span>{thumbsCount}</span>}
                </button>
                <span className="flex items-center gap-1 text-sm text-muted-foreground">
                  <MessageCircle className="h-4 w-4" />
                  {commentCount}
                </span>
                <button
                  onClick={handleShare}
                  aria-label="Share this listing"
                  className={`flex items-center gap-1 text-sm text-muted-foreground ${catConfig.hoverText} transition-colors`}
                >
                  <Share2 className="h-4 w-4" />
                </button>

                <div className="flex-1" />

                {listing.ctaLink && (
                  <a href={listing.ctaLink} target="_blank" rel="noopener noreferrer"
                    aria-label="Visit external link"
                    className={`text-muted-foreground ${catConfig.hoverText} transition-colors`}
                    title={listing.category === "events" ? "RSVP" : listing.category === "jobs" ? "Apply" : "More Info"}>
                    <ExternalLink className="h-4 w-4" />
                  </a>
                )}
                {listing.website && (
                  <a href={listing.website} target="_blank" rel="noopener noreferrer" aria-label="Visit website" className={`text-muted-foreground ${catConfig.hoverText} transition-colors`} title="Website">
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
            </div>

            {/* Right: Comments */}
            <div className="lg:w-[380px] lg:border-l lg:border-foreground/10 lg:pl-6 flex-shrink-0">
              <CommentSection listingId={listing.id} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
});
