/**
 * MarketplaceFilters.tsx — Search bar, category tabs, sort controls, and view toggle.
 *
 * The search placeholder dynamically reflects the active category.
 */

import { Input } from "@/components/ui/input";
import { Search, ArrowDownAZ, ArrowUpAZ, Clock, History, X, LayoutGrid, List } from "lucide-react";
import { ListingCategory, CATEGORY_TAB_LABELS, toggleLabelVariant } from "@/types/listing";
import { Button } from "@/components/ui/button";
import { CATEGORIES, CATEGORY_ORDER } from "@/config/categories";
import { Logo } from "@/components/Logo";
import { useState, useEffect, useRef } from "react";

type SortOption = "newest" | "oldest" | "alphabetical" | "alphabetical-reverse";

interface MarketplaceFiltersProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  categoryFilter: ListingCategory | "all";
  onCategoryChange: (value: ListingCategory | "all") => void;
  sortBy: SortOption;
  onSortChange: (value: SortOption) => void;
  showLogo?: boolean;
  logoColorClass?: string;
  /** Current page background color — used to fill the logo arrows as cut-outs. */
  logoBgColor?: string;
  viewLayout?: "grid" | "list";
  onViewLayoutChange?: (value: "grid" | "list") => void;
}

/** Returns a dynamic placeholder based on the active category */
function getSearchPlaceholder(category: ListingCategory | "all"): string {
  switch (category) {
    case "goods": return "Search Goods...";
    case "services": return "Search Services...";
    case "events": return "Search Events...";
    case "jobs": return "Search Jobs...";
    case "announcements": return "Search Announcements...";
    case "forum": return "Search Forum...";
    default: return "Search .Place...";
  }
}

export function MarketplaceFilters({
  searchQuery,
  onSearchChange,
  categoryFilter,
  onCategoryChange,
  sortBy,
  onSortChange,
  showLogo = false,
  logoColorClass = "text-primary",
  logoBgColor = "#faf8f4",
  viewLayout = "grid",
  onViewLayoutChange,
}: MarketplaceFiltersProps) {
  const currentCategory = CATEGORIES[categoryFilter];
  const [showLogoInSearch, setShowLogoInSearch] = useState(false);

  useEffect(() => {
    if (showLogo && !showLogoInSearch) {
      setShowLogoInSearch(true);
    }
  }, [showLogo, showLogoInSearch]);

  /* Logo: scrolls to top. Five quick clicks (within 600ms of each other)
     toggle the category label variant (verbs <-> nouns). */
  const clickCount = useRef(0);
  const lastClick = useRef(0);
  const handleLogoClick = (e: React.MouseEvent) => {
    e.preventDefault();
    const now = Date.now();
    clickCount.current = now - lastClick.current < 600 ? clickCount.current + 1 : 1;
    lastClick.current = now;
    if (clickCount.current >= 5) {
      clickCount.current = 0;
      toggleLabelVariant();
      return;
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleTimeSort = () => {
    onSortChange(sortBy === "newest" ? "oldest" : "newest");
  };

  const handleAlphaSort = () => {
    onSortChange(sortBy === "alphabetical" ? "alphabetical-reverse" : "alphabetical");
  };

  const isTimeActive = sortBy === "newest" || sortBy === "oldest";
  const isAlphaActive = sortBy === "alphabetical" || sortBy === "alphabetical-reverse";

  return (
    <div className="space-y-4">
      <div className="flex gap-2 items-center">
        {/* Logo */}
        <div className="flex-shrink-0 flex items-center justify-center group" style={{ width: '60px' }}>
          <a href="#top" aria-label=".Place home — scroll to top" onClick={handleLogoClick}>
            <Logo className="h-12 max-sm:h-[28px]" />
          </a>
        </div>
        {/* Search input with dynamic placeholder */}
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder={getSearchPlaceholder(categoryFilter)}
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            className="pl-9 pr-8 bg-card border-foreground/80 font-archivo-black text-sm"
          />
          {searchQuery && (
            <button
              onClick={() => onSearchChange("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 h-5 w-5 flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
              aria-label="Clear search"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        {/* Sort + view toggle buttons */}
        <div className="flex gap-1">
          <Button
            variant="outline"
            size="sm"
            onClick={handleTimeSort}
            aria-label="Sort by recent"
            className={`px-3 ${isTimeActive ? currentCategory.sortActive : ""}`}
          >
            {sortBy === "oldest" ? <History className="h-4 w-4" /> : <Clock className="h-4 w-4" />}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleAlphaSort}
            aria-label="Sort alphabetically"
            className={`px-3 ${isAlphaActive ? currentCategory.sortActive : ""}`}
          >
            {sortBy === "alphabetical-reverse" ? <ArrowUpAZ className="h-4 w-4" /> : <ArrowDownAZ className="h-4 w-4" />}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => onViewLayoutChange?.(viewLayout === "grid" ? "list" : "grid")}
            aria-label="Toggle view"
            className="px-3"
          >
            {viewLayout === "grid" ? <List className="h-4 w-4" /> : <LayoutGrid className="h-4 w-4" />}
          </Button>
        </div>
      </div>
      {/* Category tabs */}
      <div className="flex flex-wrap gap-2 justify-center">
        {CATEGORY_ORDER.map((cat) => {
          const isActive = categoryFilter === cat;
          const catConfig = CATEGORIES[cat];
          const Icon = catConfig.icon;
          return (
            <button
              key={cat}
              onClick={() => onCategoryChange(cat)}
              aria-label={`Filter by ${cat === "all" ? "All" : CATEGORY_TAB_LABELS[cat]}`}
              aria-pressed={isActive}
              className={`px-3 py-2 text-sm font-medium font-archivo-black transition-all flex items-center gap-1.5 ${
                isActive ? catConfig.activeBg : `${catConfig.bgColor} ${catConfig.textColor} hover:opacity-80`
              }`}
            >
              <Icon className="h-4 w-4" />
              <span className="hidden sm:inline">
                {cat === "all" ? "All" : CATEGORY_TAB_LABELS[cat]}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
