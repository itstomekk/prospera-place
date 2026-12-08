/**
 * TagCloud.tsx — Displays popular tags from all listings.
 *
 * Shows tags with more than 2 occurrences, sized by frequency.
 * Each tag displays its occurrence count as a superscript number.
 */

import { useMemo } from "react";
import { Listing } from "@/types/listing";

interface TagCloudProps {
  listings: Listing[];
  onTagClick: (tag: string) => void;
}

export function TagCloud({ listings, onTagClick }: TagCloudProps) {
  const tagCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    listings.forEach((l) => {
      l.tags?.forEach((tag) => {
        const t = tag.trim().toLowerCase();
        if (t) counts[t] = (counts[t] ?? 0) + 1;
      });
    });
    // Only show tags with more than 2 occurrences, sorted by frequency
    return Object.entries(counts)
      .filter(([, count]) => count > 2)
      .sort((a, b) => b[1] - a[1]);
  }, [listings]);

  if (tagCounts.length === 0) return null;

  const maxCount = tagCounts[0][1];
  const minCount = tagCounts[tagCounts.length - 1][1];

  // Subtle size variation — barely changes with frequency.
  const getSize = (count: number) => {
    if (maxCount === minCount) return 0.95;
    const ratio = (count - minCount) / (maxCount - minCount);
    return 0.85 + ratio * 0.35; // 0.85rem .. 1.20rem
  };

  const getOpacity = (count: number) => {
    if (maxCount === minCount) return 0.8;
    const ratio = (count - minCount) / (maxCount - minCount);
    return 0.55 + ratio * 0.45;
  };

  return (
    <section className="py-6 px-[15px]">
      <h2 className="text-sm font-medium text-muted-foreground mb-3 text-center">Popular Tags</h2>
      <div
        className="w-full"
        style={{ textAlign: "justify", textAlignLast: "justify" } as React.CSSProperties}
      >
        {tagCounts.map(([tag, count], i) => (
          <button
            key={tag}
            onClick={() => onTagClick(tag)}
            className="text-foreground hover:text-primary transition-colors cursor-pointer leading-tight inline align-baseline"
            style={{
              fontSize: `${getSize(count)}rem`,
              opacity: getOpacity(count),
              marginRight: i === tagCounts.length - 1 ? 0 : "0.5rem",
            }}
          >
            {tag}<sup className="text-[0.6em] ml-0.5 opacity-70">({count})</sup>
          </button>
        ))}
      </div>
    </section>
  );
}
