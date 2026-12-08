/**
 * useListingCounts.ts — React-query hook for aggregated listing engagement counts.
 *
 * Fetches all thumb counts, comment counts, and current user's thumb state
 * from /api/counts in one request. Results are cached for 30s.
 */

import { useQuery } from "@tanstack/react-query";
import { countsApi } from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";

export interface ListingCounts {
  thumbsCountById: Map<string, number>;
  commentCountById: Map<string, number>;
  /** Set of listing IDs the current user has thumbed */
  userThumbedIds: Set<string>;
}

const EMPTY_COUNTS: ListingCounts = {
  thumbsCountById: new Map(),
  commentCountById: new Map(),
  userThumbedIds: new Set(),
};

export function useListingCounts(): ListingCounts {
  const { user } = useAuth();

  const { data } = useQuery({
    queryKey: ["listing-counts", user?.id ?? "anon"],
    queryFn: async () => {
      const res = await countsApi.get();
      return {
        thumbsCountById: new Map(Object.entries(res.thumbs)),
        commentCountById: new Map(Object.entries(res.comments)),
        userThumbedIds: new Set(res.mine),
      };
    },
    staleTime: 30_000, // 30s — avoids refetching on every navigation
  });

  return data ?? EMPTY_COUNTS;
}
