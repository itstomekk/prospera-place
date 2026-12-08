/**
 * useNewActivity.ts — Track whether a listing has new activity since the user last viewed it.
 *
 * Uses localStorage to store per-listing "last seen" and "last activity" timestamps.
 * This is intentionally client-only: it tracks the current device's viewing history,
 * not a server-side read/unread state.
 */

import { getStore, setStore } from "@/lib/store";

const LAST_SEEN_KEY = "agora_last_seen";
const LAST_ACTIVITY_KEY = "agora_last_activity";

type TimestampMap = Record<string, number>;

/** Get the timestamp when this listing was last opened on this device */
export function getLastSeenAt(listingId: string): number | null {
  const map = getStore<TimestampMap>(LAST_SEEN_KEY, {});
  return map[listingId] ?? null;
}

/** Mark a listing as "seen" right now (called when ListingModal opens) */
export function markListingAsSeen(listingId: string): void {
  const map = getStore<TimestampMap>(LAST_SEEN_KEY, {});
  map[listingId] = Date.now();
  setStore(LAST_SEEN_KEY, map);
}

/** Record that new activity happened on a listing (called on comment/thumb add) */
export function updateLastActivity(listingId: string): void {
  const map = getStore<TimestampMap>(LAST_ACTIVITY_KEY, {});
  map[listingId] = Date.now();
  setStore(LAST_ACTIVITY_KEY, map);
}

/** Check if a listing has unseen activity (shows dot indicator on card) */
export function hasNewActivity(listingId: string): boolean {
  const lastSeen = getLastSeenAt(listingId);
  const lastActivity = getStore<TimestampMap>(LAST_ACTIVITY_KEY, {})[listingId] ?? null;

  if (lastSeen === null && lastActivity !== null) return true;
  if (lastSeen !== null && lastActivity !== null && lastActivity > lastSeen) return true;
  return false;
}
