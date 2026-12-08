import { Skeleton } from "@/components/ui/skeleton";

export function ListingCardSkeleton() {
  return (
    <div className="relative min-h-[10rem] flex flex-col border border-foreground/20 p-3 bg-card">
      <Skeleton className="h-4 w-3/4 mb-2" />
      <Skeleton className="h-3 w-full mb-1" />
      <Skeleton className="h-3 w-5/6 mb-1" />
      <Skeleton className="h-3 w-2/3" />
      <div className="flex-1 min-h-4" />
      <Skeleton className="h-2.5 w-1/2 mb-2" />
      <div className="flex items-center justify-between pt-1.5 mt-1 border-t border-foreground/10">
        <Skeleton className="h-2.5 w-1/3" />
        <Skeleton className="h-2.5 w-8" />
      </div>
    </div>
  );
}

export function ListingRowSkeleton() {
  return (
    <div className="flex items-center gap-3 px-3 py-2.5 border-b border-foreground/10">
      <Skeleton className="h-3 w-3 flex-shrink-0" />
      <Skeleton className="h-3.5 w-1/4" />
      <Skeleton className="h-3 w-1/3 hidden sm:block" />
      <div className="flex-1" />
      <Skeleton className="h-3 w-16" />
    </div>
  );
}

export function SkeletonGrid({ count = 6, layout = "grid" }: { count?: number; layout?: "grid" | "list" }) {
  if (layout === "list") {
    return (
      <div className="mx-2 sm:mx-[15px] bg-card border border-foreground/80">
        {Array.from({ length: count }).map((_, i) => (
          <ListingRowSkeleton key={i} />
        ))}
      </div>
    );
  }
  return (
    <div className="tile-grid grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-[15px] px-2 sm:px-[15px]">
      {Array.from({ length: count }).map((_, i) => (
        <ListingCardSkeleton key={i} />
      ))}
    </div>
  );
}
