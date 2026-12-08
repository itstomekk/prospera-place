/**
 * CommentSection.tsx — Supabase-backed comments with likes.
 *
 * Renders a per-listing comment thread. Comments and likes are persisted
 * in the `comments` and `comment_likes` Supabase tables.
 * Only verified users can post comments or toggle likes.
 * Supports pasting images from clipboard into comments.
 */

import { useState, useCallback } from "react";
import { Input } from "@/components/ui/input";
import { Send, ThumbsUp, Lock } from "lucide-react";
import { toggleCommentLike } from "@/lib/commentLikes";
import { Markdown } from "@/components/Markdown";
import { updateLastActivity } from "@/hooks/useNewActivity";
import { useAuth } from "@/contexts/AuthContext";
import { InlineUnlockBlock } from "@/components/auth/InlineUnlockBlock";

import { commentsApi } from "@/lib/api";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getImageFromClipboard, uploadImage } from "@/lib/imageUpload";
import { useToast } from "@/hooks/use-toast";

const MAX_COMMENT_LENGTH = 500;
const COOLDOWN_MS = 3000;

interface CommentRow {
  id: string;
  author: string;
  content: string;
  created_at: string | null;
  user_id: string;
  listing_id: string;
}

// ── Single comment with like toggle ──────────────────────────────

function CommentItem({ comment, likesCount, hasLiked, onToggleLike }: {
  comment: CommentRow;
  likesCount: number;
  hasLiked: boolean;
  onToggleLike: () => void;
}) {
  return (
    <div className="text-sm group">
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1 min-w-0">
          <span className="font-medium">{comment.author}:</span>{" "}
          <span className="text-muted-foreground break-words [&_p:last-child]:mb-0 [&_p]:inline">
            <Markdown>{comment.content}</Markdown>
          </span>
        </div>
        <button
          onClick={onToggleLike}
          className={`flex items-center gap-1 text-xs shrink-0 transition-colors ${
            hasLiked ? "text-primary" : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <ThumbsUp className={`h-3 w-3 ${hasLiked ? "fill-current" : ""}`} />
          {likesCount > 0 && <span>{likesCount}</span>}
        </button>
      </div>
    </div>
  );
}

// ── Main CommentSection ──────────────────────────────────────────

export function CommentSection({ listingId }: { listingId: string }) {
  const [newComment, setNewComment] = useState("");
  const [lastSubmitTime, setLastSubmitTime] = useState(0);
  const [customName, setCustomName] = useState("");
  const { isVerified, setShowVerificationPrompt, user, profile, isSuperUser } = useAuth();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  // Fetch comments for this listing
  const { data: comments = [] } = useQuery({
    queryKey: ["comments", listingId],
    queryFn: async () => {
      const data = await commentsApi.list(listingId);
      return (data ?? []) as CommentRow[];
    },
  });

  // Fetch all likes for comments in this listing
  const commentIds = comments.map((c) => c.id);
  const { data: likesData } = useQuery({
    queryKey: ["comment-likes", listingId, commentIds.join(","), user?.id ?? "anon"],
    queryFn: async () => {
      if (commentIds.length === 0) return { counts: {} as Record<string, number>, userLiked: new Set<string>() };
      const data = await commentsApi.likes(listingId);
      return { counts: data.counts, userLiked: new Set<string>(data.mine) };
    },
    enabled: commentIds.length > 0,
  });

  // Post a new comment
  const addComment = useMutation({
    mutationFn: async (content: string) => {
      if (!user) throw new Error("Not authenticated");
      const authorName = (isSuperUser && customName.trim()) 
        ? customName.trim() 
        : (profile?.username || user.email?.split("@")[0] || "Anonymous");
      // The server sets the author from the profile; admins may override it.
      await commentsApi.add(listingId, content, authorName);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["comments", listingId] });
      queryClient.invalidateQueries({ queryKey: ["listing-counts"] });
      updateLastActivity(listingId);
    },
  });

  // Toggle like on a comment
  const toggleLike = useMutation({
    mutationFn: async (commentId: string) => {
      if (!user) throw new Error("Not authenticated");
      await toggleCommentLike(commentId, user.id);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["comment-likes", listingId] });
    },
  });

  /** Handle pasting images from clipboard into comment input */
  const handlePaste = useCallback(async (e: React.ClipboardEvent) => {
    const imageFile = getImageFromClipboard(e);
    if (!imageFile || !user) return;
    e.preventDefault();
    toast({ description: "Uploading image..." });
    const url = await uploadImage(imageFile, user.id);
    if (url) {
      setNewComment(prev => prev + (prev ? " " : "") + url);
      toast({ description: "Image ready — hit send!" });
    } else {
      toast({ description: "Image upload failed", variant: "destructive" });
    }
  }, [user, toast]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    // Unverified users can't post — surface the unlock/verify popup
    if (!isVerified || !user) {
      setShowVerificationPrompt(true);
      return;
    }
    const now = Date.now();
    if (now - lastSubmitTime < COOLDOWN_MS) return;

    const trimmed = newComment.trim().slice(0, MAX_COMMENT_LENGTH);
    if (!trimmed) return;

    addComment.mutate(trimmed);
    setNewComment("");
    setLastSubmitTime(now);
  };

  const handleLikeToggle = (commentId: string) => {
    if (!isVerified) {
      setShowVerificationPrompt(true);
      return;
    }
    toggleLike.mutate(commentId);
  };

  return (
    <div className="space-y-3">
      {comments.length > 0 && (
        <div className="space-y-2 max-h-60 overflow-y-auto">
          {comments.map((comment) => (
            <CommentItem
              key={comment.id}
              comment={comment}
              likesCount={likesData?.counts[comment.id] ?? 0}
              hasLiked={likesData?.userLiked.has(comment.id) ?? false}
              onToggleLike={() => handleLikeToggle(comment.id)}
            />
          ))}
        </div>
      )}

      {!isVerified ? (
        /* Prominent sign-in block — replaces the comment box for guests so the
           requirement to verify an email is impossible to miss. */
        <InlineUnlockBlock />
      ) : (
      <form onSubmit={handleSubmit} className="flex gap-2">
        {isSuperUser && (
          <Input
            placeholder="Name..."
            value={customName}
            onChange={(e) => setCustomName(e.target.value.slice(0, 30))}
            className="w-24 text-sm h-8 bg-transparent shrink-0"
            maxLength={30}
          />
        )}
        <div className="flex-1 relative">
          <Input
            placeholder="Add comment (paste images)..."
            value={newComment}
            onChange={(e) => setNewComment(e.target.value.slice(0, MAX_COMMENT_LENGTH))}
            onPaste={handlePaste}
            className="pr-8 text-sm h-8 bg-transparent"
            maxLength={MAX_COMMENT_LENGTH}
          />
          <button
            type="submit"
            disabled={!newComment.trim() || addComment.isPending}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground disabled:opacity-30"
          >
            <Send className="h-4 w-4" />
          </button>
        </div>
      </form>
      )}

    </div>
  );
}
