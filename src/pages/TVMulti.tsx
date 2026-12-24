/**
 * TVMulti.tsx — Fullscreen signage variant showing 6 cards at once.
 *
 * Same look as the main grid (search bar + category buttons + cards), but the
 * visible window of listings rotates every few seconds so a TV keeps cycling
 * through the newest notes.
 */

import { useState, useEffect, useMemo } from "react";
import { ListingCard } from "@/components/marketplace/ListingCard";
import { MarketplaceFilters } from "@/components/marketplace/MarketplaceFilters";
import { SEOHead } from "@/components/SEOHead";
import { useLatestListings } from "@/hooks/useLatestListings";
import { getCategoryPageBg, CATEGORIES } from "@/config/categories";
import { ListingCategory } from "@/types/listing";
import { useListingCounts } from "@/hooks/useListingCounts";
import { SITE_URL } from "@/lib/site";

const PAGE_SIZE = 6;
const ROTATE_INTERVAL = 10_000; // ms per page of cards

export default function TVMulti() {
  const { data: listings = [] } = useLatestListings(30);
  const listingCounts = useListingCounts();
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<ListingCategory | "all">("all");
  const [page, setPage] = useState(0);

  // Apply search + category filters
  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return listings.filter((l) => {
      if (categoryFilter !== "all" && l.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        l.name.toLowerCase().includes(q) ||
        l.shortDescription.toLowerCase().includes(q) ||
        l.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [listings, searchQuery, categoryFilter]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));

  // Rotate the visible window of cards
  useEffect(() => {
    if (pageCount <= 1) return;
    const timer = setInterval(() => setPage((p) => (p + 1) % pageCount), ROTATE_INTERVAL);
    return () => clearInterval(timer);
  }, [pageCount]);

  // Reset to the first page when filters change
  useEffect(() => setPage(0), [searchQuery, categoryFilter]);

  const visible = filtered.slice((page % pageCount) * PAGE_SIZE, (page % pageCount) * PAGE_SIZE + PAGE_SIZE);
  const bgColor = getCategoryPageBg(categoryFilter);

  return (
    <>
      <SEOHead
        title="Digital Signage Wall"
        description="Live wall of the newest community notes on .Place — goods, services, events, jobs and discussions from Próspera and Roatán."
        canonical={`${SITE_URL}/tvmulti`}
      />
      <div className="h-screen w-screen flex flex-col overflow-hidden bg-grain" style={{ backgroundColor: bgColor }}>
        <div className="px-[15px] py-3 shrink-0">
          <MarketplaceFilters
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            categoryFilter={categoryFilter}
            onCategoryChange={setCategoryFilter}
            sortBy="newest"
            onSortChange={() => {}}
            logoBgColor={bgColor}
            logoColorClass={CATEGORIES[categoryFilter].iconColor}
          />
        </div>

        <main className="flex-1 overflow-hidden px-[15px] pb-[15px]">
          <h1 className="sr-only">.Place — newest community notes</h1>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 auto-rows-min content-start gap-[15px]">
            {visible.map((listing) => (
              <ListingCard
                key={listing.id}
                listing={listing}
                showCategoryShadow
                thumbsCount={listingCounts.thumbsCountById.get(listing.id) ?? 0}
                commentCount={listingCounts.commentCountById.get(listing.id) ?? 0}
              />
            ))}
          </div>
        </main>
      </div>
    </>
  );
}
