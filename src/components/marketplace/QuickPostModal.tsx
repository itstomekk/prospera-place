/**
 * QuickPostModal.tsx — Inline-editable modal for creating/editing listings.
 *
 * Supports immediate publication as "approved" with a 60-minute edit window.
 * Includes clipboard image paste support for description fields.
 * If user is not verified, shows an inline email capture form.
 */

import { useState, useEffect, useCallback, useRef } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { X, Clock, Zap, Lock, RefreshCw } from "lucide-react";
import { ListingCategory, CATEGORY_LABELS } from "@/types/listing";
import { CATEGORIES, CATEGORY_ORDER, MODAL_SHADOW_STYLE } from "@/config/categories";
import { ScrollArea } from "@/components/ui/scroll-area";
import { motion, AnimatePresence } from "framer-motion";
import { useAuth } from "@/contexts/AuthContext";
import { listingsApi } from "@/lib/api";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { formatDateTimeHonduras } from "@/lib/formatters";
import { useBodyScrollLock } from "@/hooks/useBodyScrollLock";
import { getImageFromClipboard, uploadImage } from "@/lib/imageUpload";

interface QuickPostModalProps {
  open: boolean;
  onClose: () => void;
  onPublished?: () => void;
  editingListingId?: string;
  editingData?: EditableFields;
  prefersReducedMotion?: boolean;
}

interface EditableFields {
  category: ListingCategory;
  name: string;
  shortDescription: string;
  longDescription: string;
  authorName: string;
  location: string;
  website: string;
  email: string;
  phoneNumber: string;
  instagram: string;
  eventDate: string;
  eventTime: string;
  eventHost: string;
  ctaLink: string;
}

const EMPTY_FIELDS: EditableFields = {
  category: "goods",
  name: "",
  shortDescription: "",
  longDescription: "",
  authorName: "",
  location: "",
  website: "",
  email: "",
  phoneNumber: "",
  instagram: "",
  eventDate: "",
  eventTime: "",
  eventHost: "",
  ctaLink: "",
};

export function QuickPostModal({ open, onClose, onPublished, editingListingId, editingData, prefersReducedMotion }: QuickPostModalProps) {
  const { user, profile, isVerified, captureEmail: authCaptureEmail } = useAuth();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [fields, setFields] = useState<EditableFields>(() => {
    if (editingData) return editingData;
    const authorName = profile?.username || profile?.email?.split("@")[0] || "";
    return { ...EMPTY_FIELDS, authorName };
  });

  const [isPublishing, setIsPublishing] = useState(false);
  const [publishedId, setPublishedId] = useState<string | null>(editingListingId || null);
  const [createdAt, setCreatedAt] = useState<string>(new Date().toISOString());
  const [remainingMinutes, setRemainingMinutes] = useState(60);

  // Inline email capture state (for non-verified users)
  const [captureEmail, setCaptureEmail] = useState("");
  const [captureLoading, setCaptureLoading] = useState(false);
  const [captureError, setCaptureError] = useState<string | null>(null);

  useEffect(() => {
    if (!editingData && profile) {
      const authorName = profile.username || profile.email?.split("@")[0] || "";
      setFields(f => ({ ...f, authorName }));
    }
  }, [profile, editingData]);

  // Countdown timer for edit window
  useEffect(() => {
    if (!publishedId) return;
    const interval = setInterval(() => {
      const elapsed = (Date.now() - new Date(createdAt).getTime()) / 1000 / 60;
      const remaining = Math.max(0, Math.ceil(60 - elapsed));
      setRemainingMinutes(remaining);
      if (remaining <= 0) clearInterval(interval);
    }, 10000);
    return () => clearInterval(interval);
  }, [publishedId, createdAt]);

  useBodyScrollLock(open);

  // Escape key closes modal
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [open, onClose]);

  const update = (key: keyof EditableFields, value: string) => {
    setFields(f => ({ ...f, [key]: value }));
  };

  const canPublish = fields.category && fields.name.trim() && fields.shortDescription.trim();
  const isEventComplete = fields.category !== "events" || (fields.eventDate && fields.eventHost && fields.ctaLink);

  /** Handle pasting images from clipboard into description fields */
  const handlePaste = useCallback(async (e: React.ClipboardEvent, field: "shortDescription" | "longDescription") => {
    const imageFile = getImageFromClipboard(e);
    if (!imageFile || !user) return;
    e.preventDefault();
    toast({ description: "Uploading image..." });
    const url = await uploadImage(imageFile, user.id);
    if (url) {
      update(field, fields[field] + (fields[field] ? "\n" : "") + url);
      toast({ description: "Image added!" });
    } else {
      toast({ description: "Image upload failed", variant: "destructive" });
    }
  }, [user, fields, toast]);

  const handlePublish = useCallback(async () => {
    if (!canPublish || !user) return;
    setIsPublishing(true);

    const row = {
      category: fields.category,
      name: fields.name.trim(),
      short_description: fields.shortDescription.trim(),
      long_description: fields.longDescription.trim() || null,
      author_name: fields.authorName.trim() || null,
      location: fields.location.trim() || null,
      website: fields.website.trim() || null,
      email: fields.email.trim() || null,
      phone_number: fields.phoneNumber.trim() || null,
      instagram: fields.instagram.trim() || null,
      event_date: fields.eventDate || null,
      event_time: fields.eventTime || null,
      event_host: fields.eventHost.trim() || null,
      cta_link: fields.ctaLink.trim() || null,
      user_id: user.id,
      status: "approved",
    };

    try {
      if (publishedId) {
        await listingsApi.update(publishedId, row);
        toast({ description: "Note updated!" });
      } else {
        const data = await listingsApi.create(row);
        setPublishedId(data.id);
        setCreatedAt(data.created_at);
        toast({ description: "Your note is live! 🎉" });
        queryClient.invalidateQueries({ queryKey: ["listings"] });
        onClose();
        onPublished?.();
        return;
      }
      queryClient.invalidateQueries({ queryKey: ["listings"] });
    } catch (err: any) {
      toast({ description: err.message || "Failed to publish", variant: "destructive" });
    } finally {
      setIsPublishing(false);
    }
  }, [canPublish, user, fields, publishedId, queryClient, toast]);

  // Ctrl+Enter to publish
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") handlePublish();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [open, handlePublish]);

  if (!open) return null;

  // If user is not verified, show inline email capture form
  if (!isVerified) {
    const handleEmailSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      setCaptureError(null);
      setCaptureLoading(true);
      const result = await authCaptureEmail(captureEmail);
      setCaptureLoading(false);
      if (result.error) {
        setCaptureError(result.error);
      } else {
        setCaptureEmail("");
        toast({ description: "Check your email for a verification link!" });
        onClose();
      }
    };

    return (
      <AnimatePresence>
        <motion.div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        >
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
          <div className="relative bg-card border-[3px] border-foreground p-8 max-w-md z-10 text-center">
            <Lock className="h-8 w-8 mx-auto mb-3 opacity-60" />
            <p className="text-lg font-semibold mb-2">Sign in to post a note</p>
            <p className="text-muted-foreground text-sm mb-4">Enter your email to get a verification link.</p>
            <form onSubmit={handleEmailSubmit} className="flex flex-col gap-3">
              <Input
                type="email"
                placeholder="your@email.com"
                value={captureEmail}
                onChange={(e) => setCaptureEmail(e.target.value)}
                className="h-10 text-sm"
                disabled={captureLoading}
                autoFocus
              />
              <Button type="submit" disabled={captureLoading || !captureEmail.trim()}>
                {captureLoading ? <RefreshCw className="h-4 w-4 animate-spin" /> : "Send verification link"}
              </Button>
            </form>
            {captureError && <p className="text-xs text-destructive mt-2">{captureError}</p>}
            <Button variant="ghost" className="mt-3 text-sm" onClick={onClose}>Cancel</Button>
          </div>
        </motion.div>
      </AnimatePresence>
    );
  }

  const catConfig = CATEGORIES[fields.category];
  const inputBase = "w-full bg-transparent outline-none placeholder:text-muted-foreground/50 focus:bg-muted/30 transition-colors px-1 -mx-1 rounded";

  return (
    <AnimatePresence>
      <motion.div
        className="fixed inset-0 z-50 flex flex-col items-center justify-center p-4 sm:p-6 md:p-8"
        initial={prefersReducedMotion ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={prefersReducedMotion ? undefined : { opacity: 0 }}
        transition={{ duration: 0.2 }}
      >
        <motion.div
          className="absolute inset-0 backdrop-blur-sm"
          style={{ backgroundColor: catConfig.modalBackdrop }}
          onClick={onClose}
        />

        <motion.div
          className="relative bg-card border-[3px] border-foreground w-full max-w-2xl max-h-[80vh] flex flex-col z-10"
          style={MODAL_SHADOW_STYLE}
          initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.95, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.95, y: 20 }}
          transition={{ duration: 0.2, ease: "easeOut" }}
          onClick={e => e.stopPropagation()}
        >
          <Button
            variant="ghost" size="icon" onClick={onClose}
            className="absolute top-1 right-1 z-10 h-6 w-6 opacity-60 hover:opacity-100"
          >
            <X className="h-3 w-3" />
          </Button>

          <ScrollArea className="flex-1">
            <div className="p-6">
              {/* Category selector */}
              <div className="flex items-center gap-2 mb-4 flex-wrap">
                {CATEGORY_ORDER.filter(c => c !== "all").map(cat => (
                  <button
                    key={cat}
                    onClick={() => update("category", cat)}
                    className={`text-xs px-2.5 py-0.5 rounded-full font-semibold border transition-colors ${
                      fields.category === cat
                        ? CATEGORIES[cat].activeBg
                        : `${CATEGORIES[cat].tagColor} opacity-60 hover:opacity-100`
                    }`}
                  >
                    {CATEGORY_LABELS[cat as ListingCategory]}
                  </button>
                ))}

                <div className="ml-auto flex flex-col items-end gap-0.5 text-xs text-muted-foreground">
                  <div className="flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    <span>posted: {formatDateTimeHonduras(createdAt)}</span>
                  </div>
                  <input
                    value={fields.authorName}
                    onChange={e => update("authorName", e.target.value)}
                    placeholder="Your name"
                    className={`${inputBase} text-right text-xs text-foreground/70 max-w-40`}
                  />
                </div>
              </div>

              <input
                value={fields.name}
                onChange={e => update("name", e.target.value)}
                placeholder="Type your title..."
                className={`${inputBase} text-2xl font-bold mb-4`}
                autoFocus
              />

              <div className="space-y-4">
                {/* Short description — supports image paste */}
                <textarea
                  value={fields.shortDescription}
                  onChange={e => update("shortDescription", e.target.value)}
                  onPaste={e => handlePaste(e, "shortDescription")}
                  placeholder="Describe briefly..."
                  rows={2}
                  className={`${inputBase} text-muted-foreground resize-none`}
                />
                {/* Long description — supports image paste */}
                <textarea
                  value={fields.longDescription}
                  onChange={e => update("longDescription", e.target.value)}
                  onPaste={e => handlePaste(e, "longDescription")}
                  placeholder="Add more details (paste images here)..."
                  rows={3}
                  className={`${inputBase} text-sm text-muted-foreground resize-none`}
                />
                <input
                  value={fields.location}
                  onChange={e => update("location", e.target.value)}
                  placeholder="📍 Location (optional)"
                  className={`${inputBase} text-sm`}
                />

                {fields.category === "events" && (
                  <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                    <input type="date" value={fields.eventDate} onChange={e => update("eventDate", e.target.value)} className={inputBase} placeholder="Event date" />
                    <input value={fields.eventTime} onChange={e => update("eventTime", e.target.value)} placeholder="Time (e.g. 7:00 PM)" className={inputBase} />
                    <input value={fields.eventHost} onChange={e => update("eventHost", e.target.value)} placeholder="Host" className={inputBase} />
                    <input value={fields.ctaLink} onChange={e => update("ctaLink", e.target.value)} placeholder="RSVP link" className={inputBase} />
                  </div>
                )}

                <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm border-t border-border pt-4">
                  <input value={fields.website} onChange={e => update("website", e.target.value)} placeholder="🌐 Website" className={inputBase} />
                  <input value={fields.email} onChange={e => update("email", e.target.value)} placeholder="✉️ Email" className={inputBase} />
                  <input value={fields.phoneNumber} onChange={e => update("phoneNumber", e.target.value)} placeholder="📱 Phone" className={inputBase} />
                  <input value={fields.instagram} onChange={e => update("instagram", e.target.value)} placeholder="📷 Instagram" className={inputBase} />
                </div>

                <div className="flex items-center justify-between pt-4 border-t border-border">
                  <div className="text-xs text-muted-foreground">
                    {publishedId ? (
                      <span className="flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {remainingMinutes > 0 ? `${remainingMinutes}min left to edit` : "Edit window closed"}
                      </span>
                    ) : (
                      <span>Ctrl+Enter to publish</span>
                    )}
                  </div>
                  <Button
                    onClick={handlePublish}
                    disabled={!canPublish || isPublishing || (publishedId !== null && remainingMinutes <= 0)}
                    className={`${catConfig.activeBg} transition-colors`}
                    size="sm"
                  >
                    <Zap className="mr-1 h-3 w-3" />
                    {publishedId ? "Update" : "Publish"}
                  </Button>
                </div>

                {!canPublish && (
                  <p className="text-xs text-muted-foreground/70">Fill in category, title, and description to publish.</p>
                )}
                {fields.category === "events" && !isEventComplete && canPublish && (
                  <p className="text-xs text-muted-foreground/70">Events also need a date, host, and RSVP link — you can add them within 60 min.</p>
                )}
              </div>
            </div>
          </ScrollArea>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
