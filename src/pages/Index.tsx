import React, { useState, useMemo, useEffect, useRef, useCallback } from "react";
import { useSearchParams, useParams, useNavigate, Link } from "react-router-dom";
import { Footer } from "@/components/layout/Footer";
import { TagCloud } from "@/components/marketplace/TagCloud";
import { Plus, LayoutGrid, List } from "lucide-react";
import { getButtonStylesFromIconColor, getCategoryPageBg, CATEGORIES } from "@/config/categories";
import { ListingCard } from "@/components/marketplace/ListingCard";
import { ListingRow } from "@/components/marketplace/ListingRow";
import { SkeletonGrid } from "@/components/marketplace/ListingCardSkeleton";
import { UnlockCard } from "@/components/marketplace/UnlockCard";
import { ListingModal } from "@/components/marketplace/ListingModal";
import { MarketplaceFilters } from "@/components/marketplace/MarketplaceFilters";
import { QuickPostModal } from "@/components/marketplace/QuickPostModal";
import { useListings } from "@/hooks/useListings";
import { ListingCategory, Listing } from "@/types/listing";
import { isEventPast, getNextOccurrence } from "@/lib/eventDateUtils";
import { useIsMobile } from "@/hooks/use-mobile";

import { sortListings, SortOption } from "@/lib/sortListings";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { AlertTriangle } from "lucide-react";
import { AnimatePresence } from "framer-motion";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { useListingCounts } from "@/hooks/useListingCounts";
import { SEOHead } from "@/components/SEOHead";
import { hasNewActivity, markListingAsSeen } from "@/hooks/useNewActivity";
import { useAuth } from "@/contexts/AuthContext";
import { AuthBanner } from "@/components/auth/AuthBanner";
import { SITE_URL } from "@/lib/site";

const UNLOCKED_CARDS_COUNT = 3;

const Index = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { id: listingIdFromUrl } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<SortOption>("newest");
  const [showQuickPost, setShowQuickPost] = useState(false);
  const [viewLayout, setViewLayout] = useState<"grid" | "list">("grid");
  const [expandedListingId, setExpandedListingId] = useState<string | null>(null);
  const [editingListing, setEditingListing] = useState<Listing | null>(null);
  const [isScrolled, setIsScrolled] = useState(false);
  const [showOlderListings, setShowOlderListings] = useState(false);
  const scrollPositionRef = useRef(0);
  const prefersReducedMotion = useReducedMotion();

  // Auth state
  const { emailCaptured, isVerified, isLoading: authLoading } = useAuth();

  // Debounce search query by 200ms
  const debouncedSearchQuery = useDebouncedValue(searchQuery, 200);

  // Track scroll to show logo in search bar
  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 100);
    };
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  // Get category from URL params, default to "all"
  const categoryFilter = (searchParams.get("category") as ListingCategory | "all") || "all";
  
  // Get selected listing from URL params OR from route param
  const selectedListingId = searchParams.get("listing") || listingIdFromUrl || null;
  
  const setCategoryFilter = (cat: ListingCategory | "all") => {
    const newParams = new URLSearchParams(searchParams);
    if (cat === "all") {
      newParams.delete("category");
    } else {
      newParams.set("category", cat);
    }
    setSearchParams(newParams);
    setShowOlderListings(false);
  };

  const { data: listings = [], isLoading: listingsLoading } = useListings();

  // Check if the listing from URL exists
  const listingNotFound = listingIdFromUrl && !listings.find(l => l.id === listingIdFromUrl);

  // If user arrives via /listing/:id route, redirect to search param based URL to preserve filters
  useEffect(() => {
    if (listingIdFromUrl && !listingNotFound) {
      const newParams = new URLSearchParams(searchParams);
      newParams.set("listing", listingIdFromUrl);
      navigate(`/?${newParams.toString()}`, { replace: true });
    }
  }, [listingIdFromUrl, listingNotFound, navigate, searchParams]);

  // Helper to check if listing matches search
  const matchesSearch = useCallback((listing: Listing, query: string): boolean => {
    if (!query) return true;
    const q = query.toLowerCase();
    return (
      listing.name.toLowerCase().includes(q) ||
      listing.shortDescription.toLowerCase().includes(q) ||
      (listing.longDescription?.toLowerCase().includes(q) ?? false) ||
      listing.tags.some((tag) => tag.toLowerCase().includes(q))
    );
  }, []);

  // Split events into upcoming and past
  const { upcomingEvents, pastEvents, nonEventListings } = useMemo(() => {
    const events = listings.filter((l) => l.category === "events");
    const nonEvents = listings.filter((l) => l.category !== "events");

    const upcoming: Listing[] = [];
    const past: Listing[] = [];

    events.forEach((event) => {
      if (isEventPast(event)) {
        past.push(event);
      } else {
        upcoming.push(event);
      }
    });

    upcoming.sort((a, b) => {
      const dateA = a.eventDate ? getNextOccurrence(a.eventDate, a.recurringPattern).getTime() : Infinity;
      const dateB = b.eventDate ? getNextOccurrence(b.eventDate, b.recurringPattern).getTime() : Infinity;
      return dateA - dateB;
    });

    past.sort((a, b) => {
      const dateA = a.eventDate ? new Date(a.eventDate).getTime() : 0;
      const dateB = b.eventDate ? new Date(b.eventDate).getTime() : 0;
      return dateB - dateA;
    });

    return { upcomingEvents: upcoming, pastEvents: past, nonEventListings: nonEvents };
  }, [listings]);

  // 30-day cutoff for "recent" listings
  const thirtyDaysAgo = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return d;
  }, []);

  // Single unified visibleListings array used for grid, split view rail, and navigation
  const visibleListings = useMemo(() => {
    if (categoryFilter === "events") {
      const upcomingFiltered = upcomingEvents.filter((l) => matchesSearch(l, debouncedSearchQuery));
      const pastFiltered = pastEvents.filter((l) => matchesSearch(l, debouncedSearchQuery));
      return [...upcomingFiltered, ...pastFiltered];
    }

    const pool = categoryFilter === "all" 
      ? listings.filter((l) => matchesSearch(l, debouncedSearchQuery))
      : nonEventListings.filter((l) => l.category === categoryFilter).filter((l) => matchesSearch(l, debouncedSearchQuery));

    return sortListings(pool, sortBy);
  }, [categoryFilter, debouncedSearchQuery, upcomingEvents, pastEvents, nonEventListings, listings, sortBy, matchesSearch]);

  // Split listings into recent and older (archived)
  const { recentListings, olderListings } = useMemo(() => {
    if (categoryFilter === "events") {
      // For events: upcoming = recent, past = archived
      const upcomingFiltered = upcomingEvents.filter((l) => matchesSearch(l, debouncedSearchQuery));
      const pastFiltered = pastEvents.filter((l) => matchesSearch(l, debouncedSearchQuery));
      return { recentListings: upcomingFiltered, olderListings: pastFiltered };
    }
    const recent: Listing[] = [];
    const older: Listing[] = [];
    visibleListings.forEach((l) => {
      // Past events always go to archived, regardless of 30-day window
      if (l.category === "events" && isEventPast(l)) {
        older.push(l);
        return;
      }
      const updatedAt = new Date(l.updatedAt || l.createdAt);
      if (updatedAt >= thirtyDaysAgo) {
        recent.push(l);
      } else {
        older.push(l);
      }
    });
    return { recentListings: recent, olderListings: older };
  }, [visibleListings, categoryFilter, thirtyDaysAgo, upcomingEvents, pastEvents, debouncedSearchQuery, matchesSearch]);

  // Main listings to render. When searching, always include archived so matches
  // aren't hidden behind the "Show older" toggle.
  const isSearching = debouncedSearchQuery.trim().length > 0;
  const mainListings = useMemo(() => {
    const includeOlder = showOlderListings || isSearching;
    return includeOlder ? [...recentListings, ...olderListings] : recentListings;
  }, [recentListings, olderListings, showOlderListings, isSearching]);

  const selectedListing = visibleListings.find(l => l.id === selectedListingId);

  // Auto-close modal if selected listing is filtered out
  useEffect(() => {
    if (selectedListingId && !selectedListing && visibleListings.length > 0) {
      // Close modal and return to grid
      const newParams = new URLSearchParams(searchParams);
      newParams.delete("listing");
      setSearchParams(newParams, { replace: true });
    }
  }, [selectedListingId, selectedListing, visibleListings, searchParams, setSearchParams]);

  // State for showing unlock modal
  const [showUnlockModal, setShowUnlockModal] = useState(false);

  const handleCardClick = useCallback((listingId: string, index: number) => {
    // If site is locked and clicking a locked card, show unlock modal
    if (!emailCaptured && index >= UNLOCKED_CARDS_COUNT) {
      setShowUnlockModal(true);
      return;
    }

    // In list view, toggle accordion expand
    if (viewLayout === "list") {
      setExpandedListingId(prev => prev === listingId ? null : listingId);
      return;
    }
    
    scrollPositionRef.current = window.scrollY;
    const newParams = new URLSearchParams(searchParams);
    newParams.set("listing", listingId);
    setSearchParams(newParams, { replace: false });
  }, [emailCaptured, searchParams, setSearchParams, viewLayout]);

  const handleModalClose = useCallback(() => {
    const newParams = new URLSearchParams(searchParams);
    newParams.delete("listing");
    setSearchParams(newParams, { replace: true });
    requestAnimationFrame(() => {
      window.scrollTo(0, scrollPositionRef.current);
    });
  }, [searchParams, setSearchParams]);

  const handleTagClick = useCallback((tag: string) => {
    setSearchQuery(tag);
    const newParams = new URLSearchParams(searchParams);
    newParams.delete("listing");
    setSearchParams(newParams, { replace: true });
  }, [searchParams, setSearchParams]);

  const handleModalNavigate = useCallback((listingId: string) => {
    const newParams = new URLSearchParams(searchParams);
    newParams.set("listing", listingId);
    setSearchParams(newParams, { replace: true });
  }, [searchParams, setSearchParams]);

  const getStatusText = () => {
    if (categoryFilter === "events") {
      return `${mainListings.length} events${olderListings.length > 0 && !showOlderListings ? ` (${olderListings.length} past archived)` : ""}`;
    }
    return `${visibleListings.length}/${listings.length}`;
  };

  const categoryConfig = CATEGORIES[categoryFilter];




  // Fetch engagement counts from Supabase (thumbs, comments, user state)
  const listingCounts = useListingCounts();

  // Tile grid component - square tiles with 15px gutters
  const isTeaser = !emailCaptured;

  const TileGrid = ({ listings, startIndex = 0 }: { listings: Listing[]; startIndex?: number }) => {
    if (viewLayout === "list") {
      return (
        <div className="mx-2 sm:mx-[15px] bg-card border border-foreground/80">
          {listings.map((listing, idx) => {
            const globalIndex = startIndex + idx;
            return (
              <ListingRow
                key={listing.id}
                listing={listing}
                onClick={() => handleCardClick(listing.id, globalIndex)}
                thumbsCount={listingCounts.thumbsCountById.get(listing.id) ?? 0}
                commentCount={listingCounts.commentCountById.get(listing.id) ?? 0}
                hasThumbed={listingCounts.userThumbedIds.has(listing.id)}
                hasNewActivity={hasNewActivity(listing.id)}
                isExpanded={expandedListingId === listing.id}
                categoryFilter={categoryFilter}
                onTagClick={handleTagClick}
              />
            );
          })}
        </div>
      );
    }
    return (
      <div className="tile-grid grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-[15px] px-2 sm:px-[15px]">
        {listings.map((listing, idx) => {
          const globalIndex = startIndex + idx;
          return (
            <div key={listing.id}>
              <ListingCard 
                listing={listing} 
                showCategoryShadow={true}
                isEventsView={categoryFilter === "events"}
                onClick={() => handleCardClick(listing.id, globalIndex)}
                thumbsCount={listingCounts.thumbsCountById.get(listing.id) ?? 0}
                commentCount={listingCounts.commentCountById.get(listing.id) ?? 0}
                hasThumbed={listingCounts.userThumbedIds.has(listing.id)}
                hasNewActivity={hasNewActivity(listing.id)}
                isTeaser={isTeaser}
                index={globalIndex}
              />
            </div>
          );
        })}
      </div>
    );
  };


  const isMobile = useIsMobile();
  const expandedListing = useMemo(
    () => (expandedListingId ? listings.find((l) => l.id === expandedListingId) : undefined),
    [expandedListingId, listings]
  );
  // On mobile + list view, when a row is expanded, tint the page bg with that listing's category color.
  const bgColor =
    isMobile && viewLayout === "list" && expandedListing
      ? getCategoryPageBg(expandedListing.category)
      : getCategoryPageBg(categoryFilter);

  // Check if we're showing the modal
  const showModal = !!selectedListing;

  // Bottom auth bar shows for guests (capture) and for unverified captured emails
  const showBanner = !isVerified && !authLoading;
  const bottomPadding = showBanner ? "pb-12" : "";


  return (
    <>
      {/* Homepage SEO. The WebSite JSON-LD lives statically in index.html — do NOT
          re-inject it here, otherwise it duplicates when a listing modal opens. */}
      <SEOHead 
        title=".Place — Goods, Services, Jobs & Forum in Próspera"
        description="Discover goods, services, events, jobs, and announcements in Próspera and Roatán. A Bitcoin-friendly community marketplace."
        canonical={`${SITE_URL}/`}
        rawTitle
      />
      {/* A /listing/:id that doesn't exist must not be indexed */}
      {listingNotFound && (
        <SEOHead
          title="Note not found"
          description="This note doesn't exist or has been removed from the .Place community marketplace."
          noindex
        />
      )}
      <div className={`min-h-screen flex flex-col bg-grain ${bottomPadding}`} style={{ backgroundColor: bgColor }}>
        
        {/* Search bar area - sits on same surface as grid gaps */}
        <div 
          className={`sticky top-0 z-10 bg-grain transition-shadow duration-200 ${isScrolled ? 'shadow-md border-b border-foreground/80' : ''}`}
          style={{ backgroundColor: bgColor }}
        >
          <div className="container mx-auto px-[15px] py-3">
            <MarketplaceFilters
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              categoryFilter={categoryFilter}
              onCategoryChange={setCategoryFilter}
              sortBy={sortBy}
              onSortChange={setSortBy}
              showLogo={isScrolled}
              logoColorClass={categoryConfig.iconColor}
              logoBgColor={bgColor}
              viewLayout={viewLayout}
              onViewLayoutChange={setViewLayout}
            />
          </div>
        </div>

        <main className="flex-1">
          {/* Visible-to-crawlers h1 (sr-only so it doesn't disturb the visual logo-led layout) */}
          <h1 className="sr-only">.Place — Community Marketplace for Próspera & Roatán</h1>
          <h2 className="sr-only">Community notes</h2>
          {listingNotFound && (
            <div className="container mx-auto px-4 py-4">
              <Alert variant="destructive">
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle>Note not found</AlertTitle>
                <AlertDescription>
                  The note you're looking for doesn't exist or has been removed.
                </AlertDescription>
              </Alert>
            </div>
          )}

          {/* Grid view */}
          <div className="relative pt-[15px] pb-[15px]">
            
            {listingsLoading ? (
              <SkeletonGrid count={6} layout={viewLayout} />
            ) : mainListings.length === 0 ? (
              <div className="text-center py-12 bg-card">
                <p className="text-muted-foreground">No notes found matching your criteria.</p>
              </div>
            ) : (
              <>
                {/* Guests see 6 real cards + 2 rows of ghost cards, nothing more */}
                <TileGrid listings={isTeaser ? mainListings.slice(0, 12) : mainListings} startIndex={0} />


                {!isTeaser && !showOlderListings && !isSearching && olderListings.length > 0 && (
                  <div className="flex items-center justify-center mt-[15px] py-4">
                    <button
                      onClick={() => setShowOlderListings(true)}
                      className="text-sm text-muted-foreground hover:text-foreground transition-colors border border-border rounded-full px-5 py-2"
                    >
                      Show older notes ({olderListings.length})
                    </button>
                  </div>
                )}
              </>
            )}
          </div>

          <div className="py-6 text-center text-xs text-muted-foreground">
            {getStatusText()}
          </div>
        </main>

        <TagCloud listings={listings} onTagClick={handleTagClick} />
        
        <Footer />

        {/* Floating action button */}
        <div className={`fixed z-40 right-6 transition-all ${showBanner ? 'bottom-24' : 'bottom-6'}`}>
          <button
            onClick={() => setShowQuickPost(true)}
            className={`h-14 w-14 rounded-full ${getButtonStylesFromIconColor(categoryConfig.iconColor).bg} text-white shadow-lg flex items-center justify-center ${getButtonStylesFromIconColor(categoryConfig.iconColor).hover} transition-colors`}
            title="New note"
            aria-label="Create new listing"
          >
            <Plus className="h-6 w-6" />
          </button>
        </div>
      </div>

      {/* Auth Banner */}
      <AuthBanner />

      {/* Quick Post Modal */}
      <QuickPostModal
        open={showQuickPost || !!editingListing}
        onClose={() => { setShowQuickPost(false); setEditingListing(null); }}
        onPublished={() => setCategoryFilter("all")}
        editingListingId={editingListing?.id}
        editingData={editingListing ? {
          category: editingListing.category,
          name: editingListing.name,
          shortDescription: editingListing.shortDescription,
          longDescription: editingListing.longDescription || "",
          authorName: editingListing.authorName || "",
          location: editingListing.location || "",
          website: editingListing.website || "",
          email: editingListing.email || "",
          phoneNumber: editingListing.phoneNumber || "",
          instagram: editingListing.instagram || "",
          eventDate: editingListing.eventDate || "",
          eventTime: editingListing.eventTime || "",
          eventHost: editingListing.eventHost || "",
          ctaLink: editingListing.ctaLink || "",
        } : undefined}
        prefersReducedMotion={prefersReducedMotion}
      />

      {/* Unlock Modal */}
      <UnlockCard open={showUnlockModal} onClose={() => setShowUnlockModal(false)} />

      {/* Modal overlay */}
      <AnimatePresence>
        {showModal && (
          <ListingModal
            listing={selectedListing}
            allListings={visibleListings}
            onClose={handleModalClose}
            onNavigate={handleModalNavigate}
            onTagClick={handleTagClick}
            onEditListing={(listing) => { setEditingListing(listing); handleModalClose(); }}
            prefersReducedMotion={prefersReducedMotion}
          />
        )}
      </AnimatePresence>
    </>
  );
};

export default Index;
