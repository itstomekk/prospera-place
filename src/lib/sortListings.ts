import { Listing } from "@/types/listing";

export type SortOption = "newest" | "oldest" | "alphabetical" | "alphabetical-reverse";

/** Sort listings with featured first, then by the chosen sort option */
export function sortListings(listings: Listing[], sortBy: SortOption, featuredFirst = false): Listing[] {
  return [...listings].sort((a, b) => {
    if (featuredFirst) {
      if (a.isFeatured && !b.isFeatured) return -1;
      if (!a.isFeatured && b.isFeatured) return 1;
    }
    switch (sortBy) {
      case "newest":
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      case "oldest":
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      case "alphabetical":
        return a.name.localeCompare(b.name);
      case "alphabetical-reverse":
        return b.name.localeCompare(a.name);
      default:
        return 0;
    }
  });
}
