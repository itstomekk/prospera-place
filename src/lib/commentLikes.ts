/**
 * commentLikes.ts — comment likes (toggle), stored in D1 through /api/comment-likes.
 *
 * Each verified user can like a comment once (toggle on/off).
 * Like counts are fetched per-listing inside CommentSection.
 */

import { commentsApi } from "@/lib/api";

/** Toggle a like on a comment. Returns true if added, false if removed. */
export async function toggleCommentLike(commentId: string, _userId: string): Promise<boolean> {
  const { added } = await commentsApi.toggleLike(commentId);
  return added;
}
