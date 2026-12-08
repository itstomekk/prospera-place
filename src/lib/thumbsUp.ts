/**
 * thumbsUp.ts — listing thumbs (likes), stored in D1 through /api/thumbs.
 *
 * Each verified user can give one thumb per listing (toggle on/off).
 * Superusers can stack multiple thumbs (the server allows it for admins only).
 * Thumb counts are fetched via useListingCounts hook (react-query).
 */

import { countsApi } from "@/lib/api";

/**
 * Toggle a thumb on a listing. Returns true if added, false if removed.
 * When `allowMultiple` is true (superuser), always inserts a new thumb
 * row instead of toggling — letting them stack likes on a listing.
 * `userId` is kept for call-site compatibility; the server uses the session.
 */
export async function toggleThumb(
  listingId: string,
  _userId: string,
  allowMultiple = false
): Promise<boolean> {
  const { added } = await countsApi.toggleThumb(listingId, allowMultiple);
  return added;
}
