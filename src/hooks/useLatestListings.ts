import { useQuery } from "@tanstack/react-query";
import { listingsApi } from "@/lib/api";
import { Listing } from "@/types/listing";
import { mapRowToListing } from "@/lib/mapListing";

/**
 * Fetches the N newest approved listings, ordered by creation date.
 * Used by the signage pages (/tv, /tvmulti) — small payload for fast first paint.
 */
export function useLatestListings(limit = 10) {
  return useQuery({
    queryKey: ["latest-listings", limit],
    queryFn: async (): Promise<Listing[]> => {
      const data = await listingsApi.latest(limit);
      return (data ?? []).map(mapRowToListing);
    },
    staleTime: 30_000,
    refetchInterval: 30_000,
  });
}
