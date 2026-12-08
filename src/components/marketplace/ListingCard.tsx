/**
 * ListingCard.tsx — Compact card for a listing in the grid view.
 *
 * Renders category-specific metadata (price, event date, job info),
 * engagement counts (thumbs, comments), and handles the thumb toggle.
 * Memoized to avoid unnecessary re-renders in the tile grid.
 */

import { useState, memo } from "react";
import { Listing, CATEGORY_LABELS, GOODS_CONDITION_LABELS, SERVICE_MODE_LABELS, RATE_UNIT_LABELS, JOB_TYPE_LABELS, WORK_MODE_LABELS } from "@/types/listing";
import { MapPin, Clock, ThumbsUp, MessageCircle } from "lucide-react";
import { formatSats, formatUSD } from "@/lib/formatters";
import { toggleThumb } from "@/lib/thumbsUp";
import { useToast } from "@/hooks/use-toast";
import { CATEGORIES, calculateSats } from "@/config/categories";
import { formatNextEventDate, getRecurrenceLabel, formatEventTime } from "@/lib/eventDateUtils";
import { useAuth } from "@/contexts/AuthContext";
import { useQueryClient } from "@tanstack/react-query";
import { updateLastActivity } from "@/hooks/useNewActivity";

interface ListingCardProps {
  listing: Listing;
  showCategoryShadow?: boolean;
  isEventsView?: boolean;
  onClick?: () => void;
  thumbsCount?: number;
  commentCount?: number;
  hasThumbed?: boolean;
  hasNewActivity?: boolean;
  /** Whether the user hasn't unlocked the site yet (teaser mode) */
  isTeaser?: boolean;
  /** Global position in the grid — cards at index ≥ 6 are hidden in teaser mode */
  index?: number;
}

export const ListingCard = memo(function ListingCard({ 
  listing, 
  isEventsView = false, 
  onClick,
  thumbsCount: initialThumbsCount,
  commentCount: initialCommentCount,
  hasThumbed: initialHasThumbed,
  hasNewActivity = false,
  isTeaser = false,
  index = 0,
}: ListingCardProps) {
  // In teaser mode, cards beyond index 6 are visually hidden until hovered
  const isHidden = isTeaser && index >= 6;
  const [isHovered, setIsHovered] = useState(false);
  const { toast } = useToast();
  const { setShowVerificationPrompt, user, isSuperUser } = useAuth();
  const queryClient = useQueryClient();

  // Tag visibility: only render tags when the description is short enough that
  // the tag row won't crowd it.
  const showTags = listing.shortDescription.length < 90;


  
  const thumbs = initialThumbsCount ?? 0;
  const hasThumbed = initialHasThumbed ?? false;
  const commentCount = initialCommentCount ?? 0;
  const catConfig = CATEGORIES[listing.category];

  const handleCardClick = () => {
    if (onClick) onClick();
  };

  /** Toggle thumb via the database — requires a logged-in user.
   *  Superusers can stack thumbs (insert multiple per listing). */
  const handleThumbUp = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!user) {
      setShowVerificationPrompt(true);
      return;
    }
    await toggleThumb(listing.id, user.id, isSuperUser);
    updateLastActivity(listing.id);
    queryClient.invalidateQueries({ queryKey: ["listing-counts"] });
  };

  /** Render price in sats + USD (only if basePriceUSD is set) */
  const renderPrice = (showFallback: boolean = true) => {
    if (listing.basePriceUSD) {
      const sats = listing.priceSats || calculateSats(listing.basePriceUSD);
      return (
        <div className="text-sm">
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

  /** Render category-specific metadata below the description.
   *  For events we render time/recurrence inline; the event date + location
   *  are shown in the footer (bottom-right) instead. */
  /** Join non-empty parts with " • " so the separator never leads or doubles up. */
  const joinParts = (parts: (string | null | undefined | false)[]) =>
    parts.filter(Boolean).join(" • ");

  const renderCategorySpecificInfo = () => {
    switch (listing.category) {
      case "goods": {
        const text = joinParts([
          listing.goodsCondition && GOODS_CONDITION_LABELS[listing.goodsCondition],
          listing.unitLabel,
        ]);
        return text ? <div className="text-xs text-muted-foreground">{text}</div> : null;
      }
      case "services": {
        const text = joinParts([
          listing.serviceType,
          listing.serviceMode && SERVICE_MODE_LABELS[listing.serviceMode],
          listing.rateUnit && listing.basePriceUSD && RATE_UNIT_LABELS[listing.rateUnit],
        ]);
        return text ? <div className="text-xs text-muted-foreground">{text}</div> : null;
      }
      case "events":
        if (!listing.eventTime && !listing.isRecurring) return null;
        return (
          <div className="flex items-center gap-1 text-xs text-muted-foreground">
            {listing.eventTime && (
              <>
                <Clock className="h-3 w-3" />
                {formatEventTime(listing.eventTime)}
              </>
            )}
            {listing.isRecurring && listing.recurringPattern && (
              <span>{listing.eventTime ? "/ " : ""}{getRecurrenceLabel(listing.recurringPattern)}</span>
            )}
          </div>
        );
      case "jobs": {
        const text = joinParts([
          listing.jobType && JOB_TYPE_LABELS[listing.jobType],
          listing.workMode && WORK_MODE_LABELS[listing.workMode],
          listing.salaryRangeUSDMin && listing.salaryRangeUSDMax &&
            `$${(listing.salaryRangeUSDMin / 1000).toFixed(0)}k-$${(listing.salaryRangeUSDMax / 1000).toFixed(0)}k`,
        ]);
        return text ? <div className="text-xs text-muted-foreground">{text}</div> : null;
      }
      default:
        return null;
    }
  };

  /** Determine card background — special listings get a primary tint; hover is solid white */
  const getCardBgClass = () => {
    if (listing.isSpecial && !isHovered) return "bg-primary/10";
    if (isHovered) return "bg-white";
    return "bg-card";
  };

  return (
    <div
      className={`listing-card relative h-[11rem] flex flex-col cursor-pointer border p-3 overflow-hidden transition-all duration-150 ${getCardBgClass()} ${
        isHovered 
          ? `-translate-y-0.5 ${catConfig.borderColor} ${catConfig.cardShadow}` 
          : "border-foreground/80"
      }`}
      style={!isHovered ? { boxShadow: "0 2px 8px rgba(0, 0, 0, 0.07)" } : undefined}
      onClick={handleCardClick}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {/* New-activity pulse dot (top-left corner) */}
      {hasNewActivity && (
        <div 
          className={`listing-card-new-activity absolute top-0 left-0 w-2.5 h-2.5 ${catConfig.dotColor} animate-pulse`}
          title="New activity since last visit"
        />
      )}

      <div className="flex flex-col flex-1 min-w-0 overflow-hidden">
        {/* Title — always visible for first 6 cards, hidden for teaser cards beyond index 6 */}
        <h3 className="listing-card-title text-sm font-semibold leading-tight mb-1 pr-8 line-clamp-2">
          <span className={`${catConfig.iconColor} mr-0.5 text-lg leading-none`}>&raquo;</span>
          {(!isHidden || isHovered) ? listing.name : ""}
        </h3>

        {/* Description area — flex-1 with centered content so short descriptions
            sit in the vertical middle of the card. Also acts as the slack-detector
            for showing tags: if this box grows beyond ~2 lines of text, tags fit. */}
        <div
          className="listing-card-spacer flex-1 min-h-0 flex items-center overflow-hidden"
        >
          {(!isHidden || isHovered) && (
            <p className="listing-card-description text-xs text-muted-foreground line-clamp-3 w-full">
              {listing.shortDescription}
            </p>
          )}
        </div>


        {/* Category-specific metadata (condition, event date, job type, etc.) */}
        {(!isHidden || isHovered) && (
          <div className="listing-card-category-info text-[10px] flex-shrink-0">
            {renderCategorySpecificInfo()}
          </div>
        )}

        {/* Tags row — only shown when the spacer has measurable empty space,
            so cards with long descriptions don't get cramped.
            A right-edge gradient mask softly fades any overflowing tag instead
            of hard-clipping it mid-word at the card border. flex-shrink-0 on
            each tag prevents the last visible tag from being squeezed. */}
        {(!isHidden || isHovered) && showTags && listing.tags.length > 0 && (
          <div
            className="flex flex-nowrap gap-1 text-[10px] text-muted-foreground/60 flex-shrink-0 pt-1 overflow-hidden whitespace-nowrap max-h-4"
            style={{
              maskImage: "linear-gradient(to right, black calc(100% - 24px), transparent)",
              WebkitMaskImage: "linear-gradient(to right, black calc(100% - 24px), transparent)",
            }}
          >
            {listing.tags.map(t => <span key={t} className="flex-shrink-0">#{t}</span>)}
          </div>
        )}

        {/* Footer — left: date/author OR (events) date+location. Right: engagement. */}
        <div
          className="listing-card-footer flex items-center justify-between text-[10px] gap-2 flex-shrink-0"
          style={{
            borderTop: "1px solid rgba(0, 0, 0, 0.06)",
            paddingTop: "8px",
            marginTop: "auto",
          }}
        >
          {(!isHidden || isHovered) ? (
            <div className="listing-card-meta flex items-center gap-1.5 truncate min-w-0 flex-1 text-muted-foreground">
              {listing.category === "events" ? (
                <>
                  {listing.eventDate && (
                    <span className="bg-[#79c93c] text-white text-[10px] font-bold px-1.5 py-0.5 flex-shrink-0 whitespace-nowrap">
                      {formatNextEventDate(listing)}
                    </span>
                  )}
                  {listing.location && (
                    <span className="flex items-center gap-0.5 min-w-0">
                      <MapPin className="h-3 w-3 flex-shrink-0" />
                      <span className="truncate">{listing.location}</span>
                    </span>
                  )}
                </>
              ) : (
                <>
                  {listing.category === "goods" && renderPrice(false)}
                  <span className="truncate whitespace-nowrap">
                    {new Date(listing.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                    {listing.authorName ? ` by ${listing.authorName}` : ""}
                  </span>
                </>
              )}
            </div>
          ) : (
            <div className="flex-1 min-w-0" />
          )}

          {/* Engagement (likes + comments) — bottom right */}
          <div className="flex items-center gap-2 flex-shrink-0 text-muted-foreground">
            <button
              onClick={handleThumbUp}
              aria-label="Like this post"
              className={`flex items-center gap-0.5 hover:opacity-80 transition-opacity ${catConfig.thumbColor} group/thumb`}
            >
              <ThumbsUp className={`h-3 w-3 ${hasThumbed ? "fill-current" : ""} transition-transform group-hover/thumb:scale-[1.2]`} />
              {thumbs > 0 && thumbs}
            </button>
            {(listing.category === "forum" || commentCount > 0) && (
              <span className="flex items-center gap-0.5" aria-label="View comments">
                <MessageCircle className="h-3 w-3" />
                {commentCount > 0 && commentCount}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
});