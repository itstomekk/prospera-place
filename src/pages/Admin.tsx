/**
 * Admin Panel — /admin
 *
 * Sortable table of all listings with expandable inline detail/edit view.
 * Access: Supabase auth + has_role('admin') check.
 * Login uses OTP (same signInWithOtp flow as the rest of the app).
 */

import { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import { Listing, ListingCategory, ListingStatus, CATEGORY_LABELS } from "@/types/listing";
import { formatDateTime, formatSats, formatUSD, truncate } from "@/lib/formatters";
import {
  Check, X, Pencil, Trash2, RefreshCw, Search, Lock, Bitcoin,
  Download, Upload, Star, ShieldAlert, ChevronDown, ChevronUp,
  ArrowUpDown, Save, Eye,
} from "lucide-react";
import { SEOHead } from "@/components/SEOHead";
import { useAuth } from "@/contexts/AuthContext";
import { listingsApi } from "@/lib/api";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

/* ─── Sort types ─── */
type SortField = "name" | "short_description" | "author_name" | "created_at" | "category" | "status";
type SortDir = "asc" | "desc";

/* ─── DB row → Listing mapper ─── */
function mapDbToListing(l: any): Listing {
  return {
    id: l.id,
    category: l.category as ListingCategory,
    status: (l.status || "pending") as ListingStatus,
    name: l.name,
    shortDescription: l.short_description,
    longDescription: l.long_description || undefined,
    location: l.location || undefined,
    acceptsBTC: l.accepts_btc || false,
    tags: l.tags || [],
    basePriceUSD: l.base_price_usd ? Number(l.base_price_usd) : undefined,
    priceSats: l.price_sats ? Number(l.price_sats) : undefined,
    btcUsdRateAtLastUpdate: l.btc_usd_rate_at_last_update ? Number(l.btc_usd_rate_at_last_update) : undefined,
    website: l.website || undefined,
    instagram: l.instagram || undefined,
    email: l.email || undefined,
    phoneNumber: l.phone_number || undefined,
    authorName: l.author_name || undefined,
    goodsCondition: l.goods_condition as any || undefined,
    goodsAvailability: l.goods_availability as any || undefined,
    unitLabel: l.unit_label || undefined,
    shippingOptions: l.shipping_options || undefined,
    serviceType: l.service_type || undefined,
    serviceMode: l.service_mode as any || undefined,
    rateUnit: l.rate_unit as any || undefined,
    minEngagementHours: l.min_engagement_hours || undefined,
    eventDate: l.event_date || undefined,
    eventTime: l.event_time || undefined,
    eventEndTime: l.event_end_time || undefined,
    eventHost: l.event_host || undefined,
    isRecurring: l.is_recurring || false,
    recurringPattern: l.recurring_pattern || undefined,
    ctaLink: l.cta_link || undefined,
    jobType: l.job_type as any || undefined,
    workMode: l.work_mode as any || undefined,
    salaryRangeUSDMin: l.salary_range_usd_min || undefined,
    salaryRangeUSDMax: l.salary_range_usd_max || undefined,
    applicationDeadline: l.application_deadline || undefined,
    isFeatured: l.is_featured || false,
    isSpecial: l.is_special || false,
    createdAt: l.created_at || new Date().toISOString(),
    updatedAt: l.updated_at || new Date().toISOString(),
  };
}

/* ─── Listing → DB update payload ─── */
function listingToDbPayload(listing: Listing) {
  return {
    category: listing.category,
    status: listing.status,
    name: listing.name,
    short_description: listing.shortDescription,
    long_description: listing.longDescription || null,
    location: listing.location || null,
    accepts_btc: listing.acceptsBTC,
    tags: listing.tags,
    base_price_usd: listing.basePriceUSD || null,
    price_sats: listing.priceSats || null,
    website: listing.website || null,
    instagram: listing.instagram || null,
    email: listing.email || null,
    phone_number: listing.phoneNumber || null,
    author_name: listing.authorName || null,
    goods_condition: listing.goodsCondition || null,
    goods_availability: listing.goodsAvailability || null,
    unit_label: listing.unitLabel || null,
    shipping_options: listing.shippingOptions || null,
    service_type: listing.serviceType || null,
    service_mode: listing.serviceMode || null,
    rate_unit: listing.rateUnit || null,
    min_engagement_hours: listing.minEngagementHours || null,
    event_date: listing.eventDate || null,
    event_time: listing.eventTime || null,
    event_end_time: listing.eventEndTime || null,
    event_host: listing.eventHost || null,
    is_recurring: listing.isRecurring,
    recurring_pattern: listing.recurringPattern || null,
    cta_link: listing.ctaLink || null,
    job_type: listing.jobType || null,
    work_mode: listing.workMode || null,
    salary_range_usd_min: listing.salaryRangeUSDMin || null,
    salary_range_usd_max: listing.salaryRangeUSDMax || null,
    application_deadline: listing.applicationDeadline || null,
    is_featured: listing.isFeatured,
    updated_at: new Date().toISOString(),
  };
}

/* ═══════════════════════════════════════════════════════════════
   Status badge component
   ═══════════════════════════════════════════════════════════════ */
function StatusBadge({ status }: { status: ListingStatus }) {
  const styles: Record<ListingStatus, string> = {
    pending: "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400",
    approved: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400",
    rejected: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400",
  };
  return <Badge className={styles[status]}>{status}</Badge>;
}

/* ═══════════════════════════════════════════════════════════════
   Admin Login Form (shown when user is not authenticated)
   ═══════════════════════════════════════════════════════════════ */
function AdminLogin() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { user, signOut, requestLogin, loginWithCode, adminLogin } = useAuth();

  const [loginEmail, setLoginEmail] = useState("");
  const [loginOtp, setLoginOtp] = useState("");
  const [password, setPassword] = useState("");
  const [isAwaitingOtp, setIsAwaitingOtp] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [loginError, setLoginError] = useState("");
  const [resendCooldown, setResendCooldown] = useState(0);

  useEffect(() => {
    if (resendCooldown > 0) {
      const timer = setTimeout(() => setResendCooldown(resendCooldown - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [resendCooldown]);

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) return;
    setIsSubmitting(true);
    setLoginError("");
    const { error } = await adminLogin(password);
    setIsSubmitting(false);
    if (error) setLoginError(error);
    else {
      setPassword("");
      toast({ title: "Logged in successfully" });
    }
  };

  const handleSendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginEmail.trim()) return;
    setIsSubmitting(true);
    setLoginError("");
    try {
      const { error } = await requestLogin(loginEmail.trim());
      if (error) throw new Error(error);
      setIsAwaitingOtp(true);
      setResendCooldown(60);
      toast({ title: "Login code sent", description: "Check your email for the verification code." });
    } catch (error: any) {
      setLoginError(error.message || "Failed to send login code");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginOtp.trim() || loginOtp.length !== 6) return;
    setIsSubmitting(true);
    setLoginError("");
    try {
      const { error } = await loginWithCode(loginEmail.trim(), loginOtp.trim());
      if (error) throw new Error(error);
      toast({ title: "Logged in successfully" });
    } catch (error: any) {
      setLoginError(error.message || "Invalid verification code");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResendCode = async () => {
    if (resendCooldown > 0) return;
    setIsSubmitting(true);
    setLoginError("");
    try {
      const { error } = await requestLogin(loginEmail.trim());
      if (error) throw new Error(error);
      setResendCooldown(60);
      toast({ title: "Code resent" });
    } catch (error: any) {
      setLoginError(error.message || "Failed to resend code");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Logged in but not admin
  if (user) {
    return (
      <Card className="max-w-md mx-auto mt-20">
        <CardHeader className="text-center">
          <ShieldAlert className="h-12 w-12 text-destructive mx-auto mb-2" />
          <CardTitle>Access Denied</CardTitle>
          <CardDescription>Your account does not have admin privileges.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <p className="text-sm text-muted-foreground text-center">Logged in as: {user.email}</p>
          <Button onClick={() => signOut()} variant="outline" className="w-full">Sign Out</Button>
          <Button onClick={() => navigate("/")} className="w-full">Go to Home</Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="max-w-md mx-auto mt-20">
      <CardHeader className="text-center">
        <Lock className="h-12 w-12 text-primary mx-auto mb-2" />
        <CardTitle>Admin Login</CardTitle>
        <CardDescription>Enter your admin email to receive a login code.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <form onSubmit={handlePasswordLogin} className="space-y-2">
          <Label htmlFor="admin-password">Admin password</Label>
          <div className="flex gap-2">
            <Input
              id="admin-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={isSubmitting}
            />
            <Button type="submit" disabled={isSubmitting || !password}>Log in</Button>
          </div>
        </form>
        <p className="text-xs text-muted-foreground text-center">or get a login code by email</p>
        {!isAwaitingOtp ? (
          <form onSubmit={handleSendCode} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="admin-email">Email</Label>
              <Input
                id="admin-email"
                type="email"
                placeholder="admin@example.com"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                disabled={isSubmitting}
                autoFocus
              />
            </div>
            {loginError && <p className="text-sm text-destructive">{loginError}</p>}
            <Button type="submit" className="w-full" disabled={isSubmitting || !loginEmail.trim()}>
              {isSubmitting ? "Sending..." : "Send Login Code"}
            </Button>
            <Button type="button" variant="ghost" className="w-full" onClick={() => navigate("/")}>
              Go to Home
            </Button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="space-y-4">
            <p className="text-sm text-muted-foreground text-center">
              Code sent to <strong>{loginEmail}</strong>
            </p>
            <div className="space-y-2">
              <Label htmlFor="admin-otp">Verification Code</Label>
              <Input
                id="admin-otp"
                type="text"
                placeholder="123456"
                value={loginOtp}
                onChange={(e) => setLoginOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                disabled={isSubmitting}
                autoFocus
                maxLength={6}
              />
            </div>
            {loginError && <p className="text-sm text-destructive">{loginError}</p>}
            <Button type="submit" className="w-full" disabled={isSubmitting || loginOtp.length !== 6}>
              {isSubmitting ? "Verifying..." : "Verify & Login"}
            </Button>
            <div className="flex gap-2">
              <Button type="button" variant="outline" className="flex-1" onClick={handleResendCode} disabled={isSubmitting || resendCooldown > 0}>
                {resendCooldown > 0 ? `Resend (${resendCooldown}s)` : "Resend Code"}
              </Button>
              <Button type="button" variant="ghost" className="flex-1" onClick={() => { setIsAwaitingOtp(false); setLoginOtp(""); setLoginError(""); }}>
                Change Email
              </Button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}

/* ═══════════════════════════════════════════════════════════════
   Inline Detail Panel — expanded row with all fields + edit
   ═══════════════════════════════════════════════════════════════ */
interface DetailPanelProps {
  listing: Listing;
  onSave: (updated: Listing) => void;
  onClose: () => void;
  isSaving: boolean;
}

function DetailPanel({ listing, onSave, onClose, isSaving }: DetailPanelProps) {
  const [form, setForm] = useState<Listing>(listing);
  const [editing, setEditing] = useState(false);

  // Reset form when listing changes
  useEffect(() => { setForm(listing); setEditing(false); }, [listing]);

  const set = (field: string, value: any) => setForm((prev) => ({ ...prev, [field]: value }));

  /** Render a single field — read-only or editable */
  const Field = ({ label, field, type = "text", options }: {
    label: string; field: keyof Listing; type?: string;
    options?: { value: string; label: string }[];
  }) => {
    const value = form[field];

    if (!editing) {
      // Read-only display
      const display = value === undefined || value === null || value === ""
        ? <span className="text-muted-foreground/50">—</span>
        : typeof value === "boolean"
        ? (value ? "Yes" : "No")
        : Array.isArray(value)
        ? value.join(", ")
        : String(value);

      return (
        <div className="flex items-start gap-2 py-1">
          <span className="text-xs font-medium text-muted-foreground w-36 shrink-0">{label}</span>
          <span className="text-sm">{display}</span>
        </div>
      );
    }

    // Editable mode
    if (type === "select" && options) {
      return (
        <div className="flex items-center gap-2 py-1">
          <span className="text-xs font-medium text-muted-foreground w-36 shrink-0">{label}</span>
          <Select value={String(value || "")} onValueChange={(v) => set(field, v)}>
            <SelectTrigger className="h-8 text-sm flex-1"><SelectValue placeholder="Select" /></SelectTrigger>
            <SelectContent>
              {options.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      );
    }

    if (type === "checkbox") {
      return (
        <div className="flex items-center gap-2 py-1">
          <span className="text-xs font-medium text-muted-foreground w-36 shrink-0">{label}</span>
          <Checkbox checked={!!value} onCheckedChange={(checked) => set(field, checked === true)} />
        </div>
      );
    }

    if (type === "textarea") {
      return (
        <div className="flex items-start gap-2 py-1">
          <span className="text-xs font-medium text-muted-foreground w-36 shrink-0 pt-2">{label}</span>
          <Textarea
            value={String(value || "")}
            onChange={(e) => set(field, e.target.value)}
            rows={3}
            className="text-sm flex-1"
          />
        </div>
      );
    }

    if (type === "tags") {
      return (
        <div className="flex items-center gap-2 py-1">
          <span className="text-xs font-medium text-muted-foreground w-36 shrink-0">{label}</span>
          <Input
            value={Array.isArray(value) ? (value as string[]).join(", ") : ""}
            onChange={(e) => set(field, e.target.value.split(",").map((t: string) => t.trim()).filter(Boolean))}
            className="h-8 text-sm flex-1"
            placeholder="tag1, tag2"
          />
        </div>
      );
    }

    return (
      <div className="flex items-center gap-2 py-1">
        <span className="text-xs font-medium text-muted-foreground w-36 shrink-0">{label}</span>
        <Input
          type={type}
          value={String(value ?? "")}
          onChange={(e) => {
            const v = type === "number" ? (e.target.value ? Number(e.target.value) : undefined) : e.target.value;
            set(field, v);
          }}
          className="h-8 text-sm flex-1"
        />
      </div>
    );
  };

  const statusOptions = [
    { value: "pending", label: "Pending" },
    { value: "approved", label: "Approved" },
    { value: "rejected", label: "Rejected" },
  ];
  const categoryOptions = Object.entries(CATEGORY_LABELS).map(([k, v]) => ({ value: k, label: v }));

  return (
    <TableRow>
      <TableCell colSpan={6} className="p-0">
        <div className="border-t border-b border-primary/20 bg-muted/30 p-4">
          {/* Toolbar */}
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-semibold text-sm">{listing.name}</h3>
            <div className="flex items-center gap-2">
              {editing ? (
                <>
                  <Button
                    size="sm"
                    onClick={() => { onSave(form); }}
                    disabled={isSaving}
                    className="h-7 text-xs gap-1"
                  >
                    {isSaving ? <RefreshCw className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3" />}
                    Save
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => { setForm(listing); setEditing(false); }} className="h-7 text-xs">
                    Cancel
                  </Button>
                </>
              ) : (
                <Button size="sm" variant="outline" onClick={() => setEditing(true)} className="h-7 text-xs gap-1">
                  <Pencil className="h-3 w-3" /> Edit
                </Button>
              )}
              <Button size="sm" variant="ghost" onClick={onClose} className="h-7 text-xs">
                <X className="h-3 w-3" />
              </Button>
            </div>
          </div>

          {/* Fields grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-8 gap-y-0">
            {/* Core fields */}
            <Field label="Status" field="status" type="select" options={statusOptions} />
            <Field label="Category" field="category" type="select" options={categoryOptions} />
            <Field label="Name" field="name" />
            <Field label="Author" field="authorName" />
            <Field label="Location" field="location" />
            <Field label="Short Description" field="shortDescription" type="textarea" />
            <Field label="Long Description" field="longDescription" type="textarea" />

            {/* Pricing */}
            <Field label="Price (USD)" field="basePriceUSD" type="number" />
            <Field label="Accepts BTC" field="acceptsBTC" type="checkbox" />
            <Field label="Price (sats)" field="priceSats" type="number" />
            <Field label="Featured" field="isFeatured" type="checkbox" />

            {/* Contact */}
            <Field label="Email" field="email" />
            <Field label="Phone" field="phoneNumber" />
            <Field label="Website" field="website" />
            <Field label="Instagram" field="instagram" />
            <Field label="CTA Link" field="ctaLink" />
            <Field label="Tags" field="tags" type="tags" />

            {/* Category-specific fields */}
            {(form.category === "events" || editing) && (
              <>
                <Field label="Event Date" field="eventDate" type="date" />
                <Field label="Event Time" field="eventTime" />
                <Field label="Event End Time" field="eventEndTime" />
                <Field label="Event Host" field="eventHost" />
                <Field label="Recurring" field="isRecurring" type="checkbox" />
                <Field label="Recurring Pattern" field="recurringPattern" />
              </>
            )}
            {(form.category === "goods" || editing) && (
              <>
                <Field label="Condition" field="goodsCondition" type="select" options={[
                  { value: "new", label: "New" }, { value: "used", label: "Used" }, { value: "refurbished", label: "Refurbished" },
                ]} />
                <Field label="Availability" field="goodsAvailability" type="select" options={[
                  { value: "in_stock", label: "In Stock" }, { value: "limited", label: "Limited" },
                  { value: "pre_order", label: "Pre-order" }, { value: "made_to_order", label: "Made to Order" },
                ]} />
                <Field label="Unit Label" field="unitLabel" />
                <Field label="Shipping" field="shippingOptions" />
              </>
            )}
            {(form.category === "services" || editing) && (
              <>
                <Field label="Service Type" field="serviceType" />
                <Field label="Service Mode" field="serviceMode" type="select" options={[
                  { value: "remote", label: "Remote" }, { value: "onsite", label: "On-site" }, { value: "hybrid", label: "Hybrid" },
                ]} />
                <Field label="Rate Unit" field="rateUnit" type="select" options={[
                  { value: "per_hour", label: "Per Hour" }, { value: "per_day", label: "Per Day" },
                  { value: "per_project", label: "Per Project" }, { value: "per_month", label: "Per Month" },
                ]} />
                <Field label="Min Hours" field="minEngagementHours" type="number" />
              </>
            )}
            {(form.category === "jobs" || editing) && (
              <>
                <Field label="Job Type" field="jobType" type="select" options={[
                  { value: "full_time", label: "Full-time" }, { value: "part_time", label: "Part-time" },
                  { value: "contract", label: "Contract" }, { value: "internship", label: "Internship" },
                ]} />
                <Field label="Work Mode" field="workMode" type="select" options={[
                  { value: "onsite", label: "On-site" }, { value: "remote", label: "Remote" }, { value: "hybrid", label: "Hybrid" },
                ]} />
                <Field label="Salary Min" field="salaryRangeUSDMin" type="number" />
                <Field label="Salary Max" field="salaryRangeUSDMax" type="number" />
                <Field label="Deadline" field="applicationDeadline" type="date" />
              </>
            )}
          </div>

          {/* Metadata footer */}
          <div className="mt-3 pt-2 border-t border-border/50 flex gap-6 text-xs text-muted-foreground">
            <span>Created: {formatDateTime(listing.createdAt)}</span>
            <span>Updated: {formatDateTime(listing.updatedAt)}</span>
            <span>ID: {listing.id.slice(0, 8)}…</span>
          </div>
        </div>
      </TableCell>
    </TableRow>
  );
}

/* ═══════════════════════════════════════════════════════════════
   Sortable column header
   ═══════════════════════════════════════════════════════════════ */
function SortableHead({ label, field, sortField, sortDir, onSort }: {
  label: string; field: SortField;
  sortField: SortField; sortDir: SortDir;
  onSort: (f: SortField) => void;
}) {
  const active = sortField === field;
  return (
    <TableHead
      className="cursor-pointer select-none hover:text-foreground transition-colors"
      onClick={() => onSort(field)}
    >
      <span className="inline-flex items-center gap-1">
        {label}
        {active ? (
          sortDir === "asc" ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />
        ) : (
          <ArrowUpDown className="h-3 w-3 opacity-30" />
        )}
      </span>
    </TableHead>
  );
}

/* ═══════════════════════════════════════════════════════════════
   Main Admin page
   ═══════════════════════════════════════════════════════════════ */
const Admin = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { isAdmin, isLoading: authLoading, user, signOut } = useAuth();

  // Filters
  const [statusFilter, setStatusFilter] = useState<ListingStatus | "all">("all");
  const [categoryFilter, setCategoryFilter] = useState<ListingCategory | "all">("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Sort
  const [sortField, setSortField] = useState<SortField>("created_at");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  // Expanded row
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // SATS update
  const [isUpdatingSats, setIsUpdatingSats] = useState(false);

  // CSV import
  const [replaceOnImport, setReplaceOnImport] = useState(false);

  /* ── Fetch all listings (admin RLS sees everything) ── */
  const { data: listings = [], isLoading: listingsLoading } = useQuery({
    queryKey: ["admin-listings"],
    queryFn: async () => {
      const data = await listingsApi.all();
      return (data || []).map(mapDbToListing);
    },
    enabled: isAdmin,
  });

  /* ── Mutations ── */
  const updateStatusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: ListingStatus }) => {
      await listingsApi.update(id, { status });
    },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["admin-listings"] }); toast({ title: "Status updated" }); },
    onError: (e) => { toast({ title: "Error", description: e.message, variant: "destructive" }); },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await listingsApi.remove(id);
    },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["admin-listings"] }); toast({ title: "Listing deleted" }); },
    onError: (e) => { toast({ title: "Error", description: e.message, variant: "destructive" }); },
  });

  const toggleFeaturedMutation = useMutation({
    mutationFn: async ({ id, isFeatured }: { id: string; isFeatured: boolean }) => {
      await listingsApi.update(id, { is_featured: isFeatured });
    },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["admin-listings"] }); toast({ title: "Featured updated" }); },
    onError: (e) => { toast({ title: "Error", description: e.message, variant: "destructive" }); },
  });

  const updateListingMutation = useMutation({
    mutationFn: async (listing: Listing) => {
      const { updated_at: _ignored, ...payload } = listingToDbPayload(listing);
      await listingsApi.update(listing.id, payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-listings"] });
      toast({ title: "Note updated" });
    },
    onError: (e) => { toast({ title: "Error", description: e.message, variant: "destructive" }); },
  });

  /* ── Sort handler ── */
  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDir("asc");
    }
  };

  /* ── Filter + sort ── */
  const filteredListings = useMemo(() => {
    let result = listings.filter((l) => {
      if (statusFilter !== "all" && l.status !== statusFilter) return false;
      if (categoryFilter !== "all" && l.category !== categoryFilter) return false;
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        return l.name.toLowerCase().includes(q) || l.tags.some((t) => t.toLowerCase().includes(q)) ||
          (l.authorName || "").toLowerCase().includes(q);
      }
      return true;
    });

    result.sort((a, b) => {
      const fieldMap: Record<SortField, (l: Listing) => string> = {
        name: (l) => l.name.toLowerCase(),
        short_description: (l) => l.shortDescription.toLowerCase(),
        author_name: (l) => (l.authorName || "").toLowerCase(),
        created_at: (l) => l.createdAt,
        category: (l) => l.category,
        status: (l) => l.status,
      };
      const aVal = fieldMap[sortField](a);
      const bVal = fieldMap[sortField](b);
      const cmp = aVal < bVal ? -1 : aVal > bVal ? 1 : 0;
      return sortDir === "asc" ? cmp : -cmp;
    });

    return result;
  }, [listings, statusFilter, categoryFilter, searchQuery, sortField, sortDir]);

  /* ── SATS update ── */
  const handleUpdateSats = async () => {
    setIsUpdatingSats(true);
    const mockBtcRate = 90000;
    const toUpdate = listings.filter((l) => l.basePriceUSD);
    for (const listing of toUpdate) {
      if (listing.basePriceUSD) {
        await listingsApi.update(listing.id, {
          price_sats: Math.round((listing.basePriceUSD / mockBtcRate) * 100_000_000),
          btc_usd_rate_at_last_update: mockBtcRate,
        });
      }
    }
    await queryClient.invalidateQueries({ queryKey: ["admin-listings"] });
    setIsUpdatingSats(false);
    toast({ title: "SATS prices updated", description: `Rate: $${mockBtcRate.toLocaleString()}` });
  };

  /* ── CSV Export ── */
  const handleExportCSV = () => {
    const headers = [
      "id", "category", "status", "name", "shortDescription", "longDescription",
      "location", "acceptsBTC", "tags", "basePriceUSD", "priceSats",
      "website", "instagram", "authorName", "createdAt",
    ];
    const csvRows = [
      headers.join(","),
      ...listings.map((l) => [
        l.id, l.category, l.status,
        `"${(l.name || "").replace(/"/g, '""')}"`,
        `"${(l.shortDescription || "").replace(/"/g, '""')}"`,
        `"${(l.longDescription || "").replace(/"/g, '""')}"`,
        `"${(l.location || "").replace(/"/g, '""')}"`,
        l.acceptsBTC, `"${l.tags.join(";")}"`,
        l.basePriceUSD || "", l.priceSats || "",
        l.website || "", l.instagram || "", l.authorName || "", l.createdAt,
      ].join(",")),
    ];
    const blob = new Blob([csvRows.join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `agora-listings-${new Date().toISOString().split("T")[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast({ title: "CSV exported" });
  };

  /* ── Loading / auth guard ── */
  if (authLoading) {
    return <div className="min-h-screen flex items-center justify-center"><p className="text-muted-foreground">Loading...</p></div>;
  }

  if (!isAdmin) {
    return (
      <>
        <SEOHead title="Admin Login" description="Sign in to the .Place admin panel to moderate community notes, approve submissions, and manage listings." noindex />
        <div className="min-h-screen bg-accent/30 p-4">
          <AdminLogin />
        </div>
      </>
    );
  }

  /* ── Main admin view ── */
  return (
    <>
      <SEOHead title="Admin Panel" description="Moderate, edit, approve, and manage all community notes posted to the .Place marketplace for Próspera and Roatán." noindex />
      <div className="min-h-screen flex flex-col bg-accent/30">
        {/* Minimal header bar */}
        <header className="border-b border-border bg-background px-4 py-3 flex items-center justify-between">
          <div>
            <h1 className="text-lg font-bold text-foreground">.Place Admin</h1>
            <p className="text-xs text-muted-foreground">{user?.email}</p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={() => window.open("/", "_blank")} className="gap-1 text-xs">
              <Eye className="h-3 w-3" /> View Site
            </Button>
            <Button variant="outline" size="sm" onClick={() => signOut()} className="text-xs">Logout</Button>
          </div>
        </header>

        <main className="flex-1 p-4 max-w-[1400px] mx-auto w-full">
          {/* Toolbar */}
          <div className="flex flex-col sm:flex-row gap-3 mb-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search name, tags, author..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 h-9"
              />
            </div>
            <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as any)}>
              <SelectTrigger className="sm:w-36 h-9"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="approved">Approved</SelectItem>
                <SelectItem value="rejected">Rejected</SelectItem>
              </SelectContent>
            </Select>
            <Select value={categoryFilter} onValueChange={(v) => setCategoryFilter(v as any)}>
              <SelectTrigger className="sm:w-44 h-9"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Categories</SelectItem>
                {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                  <SelectItem key={k} value={k}>{v}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Actions bar */}
          <div className="flex flex-wrap items-center gap-2 mb-4">
            <Button size="sm" variant="outline" onClick={handleUpdateSats} disabled={isUpdatingSats} className="text-xs gap-1">
              <RefreshCw className={`h-3 w-3 ${isUpdatingSats ? "animate-spin" : ""}`} />
              Update SATS
            </Button>
            <Button size="sm" variant="outline" onClick={handleExportCSV} className="text-xs gap-1">
              <Download className="h-3 w-3" /> Export CSV
            </Button>
            <span className="text-xs text-muted-foreground ml-auto">
              {filteredListings.length} of {listings.length} listings
            </span>
          </div>

          {/* Table */}
          <Card>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <SortableHead label="Title" field="name" sortField={sortField} sortDir={sortDir} onSort={handleSort} />
                    <TableHead className="hidden md:table-cell w-[300px]">Description</TableHead>
                    <SortableHead label="Author" field="author_name" sortField={sortField} sortDir={sortDir} onSort={handleSort} />
                    <SortableHead label="Date" field="created_at" sortField={sortField} sortDir={sortDir} onSort={handleSort} />
                    <SortableHead label="Status" field="status" sortField={sortField} sortDir={sortDir} onSort={handleSort} />
                    <TableHead className="w-[140px]">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {listingsLoading ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center py-8">Loading listings...</TableCell>
                    </TableRow>
                  ) : filteredListings.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">No listings found.</TableCell>
                    </TableRow>
                  ) : filteredListings.map((listing) => (
                    <>
                      <TableRow
                        key={listing.id}
                        className={`cursor-pointer hover:bg-muted/50 ${expandedId === listing.id ? "bg-muted/30" : ""}`}
                        onClick={() => setExpandedId(expandedId === listing.id ? null : listing.id)}
                      >
                        <TableCell className="font-medium max-w-[200px]">
                          <div className="flex items-center gap-1.5">
                            {listing.isFeatured && <Star className="h-3 w-3 text-yellow-500 fill-yellow-500 shrink-0" />}
                            <span className="truncate">{listing.name}</span>
                          </div>
                        </TableCell>
                        <TableCell className="hidden md:table-cell text-muted-foreground text-sm max-w-[300px]">
                          <span className="line-clamp-1">{listing.shortDescription}</span>
                        </TableCell>
                        <TableCell className="text-sm">{listing.authorName || "—"}</TableCell>
                        <TableCell className="text-sm text-muted-foreground whitespace-nowrap">
                          {new Date(listing.createdAt).toLocaleDateString()}
                        </TableCell>
                        <TableCell><StatusBadge status={listing.status} /></TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                            {listing.status === "pending" && (
                              <>
                                <Button size="icon" variant="ghost" className="h-7 w-7 text-green-600 hover:text-green-700 hover:bg-green-100"
                                  onClick={() => updateStatusMutation.mutate({ id: listing.id, status: "approved" })}>
                                  <Check className="h-3.5 w-3.5" />
                                </Button>
                                <Button size="icon" variant="ghost" className="h-7 w-7 text-red-600 hover:text-red-700 hover:bg-red-100"
                                  onClick={() => updateStatusMutation.mutate({ id: listing.id, status: "rejected" })}>
                                  <X className="h-3.5 w-3.5" />
                                </Button>
                              </>
                            )}
                            <Button size="icon" variant="ghost"
                              className={`h-7 w-7 ${listing.isFeatured ? "text-yellow-500" : "text-muted-foreground"}`}
                              onClick={() => toggleFeaturedMutation.mutate({ id: listing.id, isFeatured: !listing.isFeatured })}>
                              <Star className={`h-3.5 w-3.5 ${listing.isFeatured ? "fill-current" : ""}`} />
                            </Button>
                            <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive hover:text-destructive"
                              onClick={() => deleteMutation.mutate(listing.id)}>
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                      {expandedId === listing.id && (
                        <DetailPanel
                          key={`detail-${listing.id}`}
                          listing={listing}
                          onSave={(updated) => updateListingMutation.mutate(updated)}
                          onClose={() => setExpandedId(null)}
                          isSaving={updateListingMutation.isPending}
                        />
                      )}
                    </>
                  ))}
                </TableBody>
              </Table>
            </div>
          </Card>
        </main>
      </div>
    </>
  );
};

export default Admin;
