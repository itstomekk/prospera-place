import { useQuery } from "@tanstack/react-query";
import { listingsApi } from "@/lib/api";
import { Listing } from "@/types/listing";
import { mapRowToListing } from "@/lib/mapListing";

export function useListings() {
  return useQuery({
    queryKey: ["listings"],
    queryFn: async () => {
      // index.html starts this request before the bundle loads (faster first paint).
      const preload = (typeof window !== "undefined") ? (window as any).__listingsPreload : null;
      if (preload) {
        (window as any).__listingsPreload = null;
        try {
          const data = await preload;
          if (Array.isArray(data)) return mapDbToListing(data);
        } catch {}
      }
      const data = await listingsApi.approved();
      return mapDbToListing(data);
    },
  });
}

function mapDbToListing(rows: any[]): Listing[] {
  return rows.map(mapRowToListing);
}
