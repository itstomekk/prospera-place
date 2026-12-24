/**
 * Submit.tsx — Full listing submission form.
 *
 * Requires email verification (Tier 2). Submits to Supabase as "pending"
 * for admin approval. Fields adapt dynamically based on selected category.
 */

import { useState } from "react";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { CheckCircle2, Lock } from "lucide-react";
import { ListingCategory, CATEGORY_LABELS } from "@/types/listing";
import { CATEGORIES } from "@/config/categories";
import { SEOHead } from "@/components/SEOHead";
import { useAuth } from "@/contexts/AuthContext";
import { AuthBanner } from "@/components/auth/AuthBanner";
import { listingsApi } from "@/lib/api";
import { SITE_URL } from "@/lib/site";

// ── Dynamic label helpers ──────────────────────────────────────

const getNameLabel = (category: ListingCategory | "") => {
  switch (category) {
    case "goods": return "What are you selling? *";
    case "services": return "What service do you offer? *";
    case "events": return "What's the event called? *";
    case "announcements": return "What's the announcement about? *";
    case "jobs": return "What position is this? *";
    case "forum": return "What's your topic about? *";
    default: return "What is this called? *";
  }
};

const getNamePlaceholder = (category: ListingCategory | "") => {
  switch (category) {
    case "goods": return "e.g., Handmade leather bags";
    case "services": return "e.g., Legal consultation services";
    case "events": return "e.g., Weekly Game Night";
    case "announcements": return "e.g., New Co-working Hours";
    case "jobs": return "e.g., Full-stack Developer";
    case "forum": return "e.g., Suggestion for community parking";
    default: return "Example: Bay Islands Coffee Roasters";
  }
};

const getShortDescPlaceholder = (category: ListingCategory | "") => {
  switch (category) {
    case "goods": return "What do you have for sale?";
    case "services": return "Describe your service briefly";
    case "events": return "Brief event description";
    case "announcements": return "Summarize the announcement";
    case "jobs": return "Brief job description";
    case "forum": return "Brief summary of your topic";
    default: return "Example: Fresh-roasted Honduran coffee for Próspera & Roatán.";
  }
};

const getLongDescPlaceholder = (category: ListingCategory | "") => {
  switch (category) {
    case "goods": return "e.g., We sell organic vegetables, fresh fruits, and homemade jams. Available at Próspera market every Saturday.";
    case "services": return "e.g., 10+ years experience in corporate law. Specializing in company formation, contracts, and compliance.";
    case "events": return "e.g., Join us every Thursday for board games and networking. All levels welcome!";
    case "announcements": return "e.g., We're extending our coworking hours until 10 PM for night owls.";
    case "jobs": return "e.g., Looking for a senior developer with React/Node experience. Equity options available.";
    case "forum": return "e.g., I think we need more shaded seating areas near the beach.";
    default: return "List key products or services, or where to see full details.";
  }
};

const getTagsPlaceholder = (category: ListingCategory | "") => {
  switch (category) {
    case "goods": return "e.g., organic, handmade, local";
    case "services": return "e.g., legal, consulting, wellness";
    case "events": return "e.g., social, games, weekly";
    case "announcements": return "e.g., news, update, community";
    case "jobs": return "e.g., developer, remote, full-time";
    case "forum": return "e.g., suggestion, improvement, idea";
    default: return "coffee, local, breakfast";
  }
};

// ── Component ──────────────────────────────────────────────────

const Submit = () => {
  const { toast } = useToast();
  const { isVerified, isLoading, user } = useAuth();
  const [submitted, setSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    category: "" as ListingCategory | "",
    name: "",
    shortDescription: "",
    longDescription: "",
    website: "",
    instagram: "",
    email: "",
    phoneNumber: "",
    location: "",
    acceptsBTC: false,
    tags: "",
    basePriceUSD: "",
    goodsCondition: "",
    goodsAvailability: "",
    unitLabel: "",
    shippingOptions: "",
    serviceType: "",
    serviceMode: "",
    rateUnit: "",
    minEngagementHours: "",
    eventDate: "",
    eventTime: "",
    eventHost: "",
    ctaLink: "",
    jobType: "",
    workMode: "",
    salaryRangeUSDMin: "",
    salaryRangeUSDMax: "",
    applicationDeadline: "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Gate: require verification
  if (!isLoading && !isVerified) {
    return (
      <>
        <SEOHead title="Share a Note" description="Submit a free note to the .Place community marketplace for Próspera and Roatán — share goods, services, jobs, events, or announcements." canonical={`${SITE_URL}/submit`} />
        <div className="min-h-screen flex flex-col bg-accent/30 pb-20">
          <Header />
          <main className="container mx-auto px-4 py-16 flex-1">
            <Card className="max-w-lg mx-auto text-center">
              <CardContent className="pt-8 pb-8">
                <Lock className="h-16 w-16 text-muted-foreground mx-auto mb-4" />
                <h2 className="text-2xl font-bold mb-2">Verify Your Email</h2>
                <p className="text-muted-foreground">Please verify your email address to submit a note.</p>
                <Button asChild className="mt-6"><a href="/">Back to Marketplace</a></Button>
              </CardContent>
            </Card>
          </main>
          <Footer />
          <AuthBanner />
        </div>
      </>
    );
  }

  const validateForm = () => {
    const newErrors: Record<string, string> = {};
    if (!formData.category) newErrors.category = "Category is required";
    if (!formData.name.trim()) newErrors.name = "Name is required";
    if (!formData.shortDescription.trim()) newErrors.shortDescription = "Short description is required";
    if (formData.email && !formData.email.match(/^[^\s@]+@[^\s@]+\.[^\s@]+$/)) {
      newErrors.email = "Please enter a valid email address";
    }
    if (formData.website && !formData.website.match(/^https?:\/\/.+/)) {
      newErrors.website = "Please enter a valid URL starting with http:// or https://";
    }
    if (formData.basePriceUSD && isNaN(parseFloat(formData.basePriceUSD))) {
      newErrors.basePriceUSD = "Please enter a valid number";
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  /** Insert listing into Supabase as "pending" for admin review */
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm()) {
      toast({ title: "Validation Error", description: "Please fix the errors in the form.", variant: "destructive" });
      return;
    }
    setIsSubmitting(true);

    let error: { message: string } | null = null;
    try {
      await listingsApi.create({
      status: "pending",
      category: formData.category,
      name: formData.name.trim(),
      short_description: formData.shortDescription.trim(),
      long_description: formData.longDescription.trim() || null,
      website: formData.website.trim() || null,
      instagram: formData.instagram.trim() || null,
      email: formData.email.trim() || null,
      phone_number: formData.phoneNumber.trim() || null,
      location: formData.location.trim() || null,
      accepts_btc: formData.acceptsBTC,
      tags: formData.tags ? formData.tags.split(",").map(t => t.trim()).filter(Boolean) : [],
      base_price_usd: formData.basePriceUSD ? parseFloat(formData.basePriceUSD) : null,
      // Category-specific fields
      goods_condition: formData.goodsCondition || null,
      goods_availability: formData.goodsAvailability || null,
      unit_label: formData.unitLabel?.trim() || null,
      shipping_options: formData.shippingOptions?.trim() || null,
      service_type: formData.serviceType?.trim() || null,
      service_mode: formData.serviceMode || null,
      rate_unit: formData.rateUnit || null,
      min_engagement_hours: formData.minEngagementHours ? parseInt(formData.minEngagementHours) : null,
      event_date: formData.eventDate || null,
      event_time: formData.eventTime?.trim() || null,
      event_host: formData.eventHost?.trim() || null,
      cta_link: formData.ctaLink?.trim() || null,
      job_type: formData.jobType || null,
      work_mode: formData.workMode || null,
      salary_range_usd_min: formData.salaryRangeUSDMin ? parseInt(formData.salaryRangeUSDMin) : null,
      salary_range_usd_max: formData.salaryRangeUSDMax ? parseInt(formData.salaryRangeUSDMax) : null,
      application_deadline: formData.applicationDeadline || null,
      });
    } catch (e) {
      error = { message: e instanceof Error ? e.message : "Submission failed" };
    }

    setIsSubmitting(false);

    if (error) {
      toast({ title: "Submission Failed", description: error.message, variant: "destructive" });
      return;
    }

    setSubmitted(true);
    toast({ title: "Note Submitted", description: "Your note has been submitted for review." });
  };

  if (submitted) {
    return (
      <div className="min-h-screen flex flex-col bg-accent/30">
        <Header />
        <main className="container mx-auto px-4 py-16 flex-1">
          <Card className="max-w-lg mx-auto text-center">
            <CardContent className="pt-8 pb-8">
              <CheckCircle2 className="h-16 w-16 text-primary mx-auto mb-4" />
              <h2 className="text-2xl font-bold mb-2">Thank You!</h2>
              <p className="text-muted-foreground">Your note is pending manual approval and will appear once approved by the admin.</p>
              <Button asChild className="mt-6"><a href="/">Back to Marketplace</a></Button>
            </CardContent>
          </Card>
        </main>
        <Footer />
      </div>
    );
  }

  // ── Category-specific form sections ────────────────────────

  const renderCategoryFields = () => {
    if (!formData.category) return null;
    switch (formData.category) {
      case "goods":
        return (
          <div className="space-y-4 p-4 bg-muted/20 rounded-lg">
            <h3 className="font-medium">Goods Details</h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Condition</Label>
                <Select value={formData.goodsCondition} onValueChange={(v) => setFormData({ ...formData, goodsCondition: v })}>
                  <SelectTrigger><SelectValue placeholder="Select condition" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="new">New</SelectItem>
                    <SelectItem value="used">Used</SelectItem>
                    <SelectItem value="refurbished">Refurbished</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Availability</Label>
                <Select value={formData.goodsAvailability} onValueChange={(v) => setFormData({ ...formData, goodsAvailability: v })}>
                  <SelectTrigger><SelectValue placeholder="Select availability" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="in_stock">In Stock</SelectItem>
                    <SelectItem value="made_to_order">Made to Order</SelectItem>
                    <SelectItem value="limited">Limited</SelectItem>
                    <SelectItem value="pre_order">Pre-order</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Unit Label</Label>
                <Input value={formData.unitLabel} onChange={(e) => setFormData({ ...formData, unitLabel: e.target.value })} placeholder="e.g., per item, per kg" />
              </div>
              <div className="space-y-2">
                <Label>Shipping Options</Label>
                <Input value={formData.shippingOptions} onChange={(e) => setFormData({ ...formData, shippingOptions: e.target.value })} placeholder="e.g., pickup only, ships island-wide" />
              </div>
            </div>
          </div>
        );
      case "services":
        return (
          <div className="space-y-4 p-4 bg-muted/20 rounded-lg">
            <h3 className="font-medium">Service Details</h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Service Type</Label>
                <Input value={formData.serviceType} onChange={(e) => setFormData({ ...formData, serviceType: e.target.value })} placeholder="e.g., legal, construction, wellness" />
              </div>
              <div className="space-y-2">
                <Label>Service Mode</Label>
                <Select value={formData.serviceMode} onValueChange={(v) => setFormData({ ...formData, serviceMode: v })}>
                  <SelectTrigger><SelectValue placeholder="Select mode" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="remote">Remote</SelectItem>
                    <SelectItem value="onsite">On-site</SelectItem>
                    <SelectItem value="hybrid">Hybrid</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Rate Unit</Label>
                <Select value={formData.rateUnit} onValueChange={(v) => setFormData({ ...formData, rateUnit: v })}>
                  <SelectTrigger><SelectValue placeholder="Select rate unit" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="per_hour">Per Hour</SelectItem>
                    <SelectItem value="per_day">Per Day</SelectItem>
                    <SelectItem value="per_project">Per Project</SelectItem>
                    <SelectItem value="retainer">Retainer</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Min Engagement Hours</Label>
                <Input type="number" value={formData.minEngagementHours} onChange={(e) => setFormData({ ...formData, minEngagementHours: e.target.value })} placeholder="e.g., 10" />
              </div>
            </div>
          </div>
        );
      case "events":
        return (
          <div className="space-y-4 p-4 bg-muted/20 rounded-lg">
            <h3 className="font-medium">Event Details</h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Event Date *</Label>
                <Input type="date" value={formData.eventDate} onChange={(e) => setFormData({ ...formData, eventDate: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Event Time</Label>
                <Input value={formData.eventTime} onChange={(e) => setFormData({ ...formData, eventTime: e.target.value })} placeholder="e.g., 7:00 PM" />
              </div>
              <div className="space-y-2">
                <Label>Host / Organizer</Label>
                <Input value={formData.eventHost} onChange={(e) => setFormData({ ...formData, eventHost: e.target.value })} placeholder="e.g., Venture Launch" />
              </div>
              <div className="space-y-2">
                <Label>RSVP / More Info Link</Label>
                <Input type="url" value={formData.ctaLink} onChange={(e) => setFormData({ ...formData, ctaLink: e.target.value })} placeholder="https://..." />
              </div>
            </div>
          </div>
        );
      case "announcements":
        return (
          <div className="space-y-4 p-4 bg-muted/20 rounded-lg">
            <h3 className="font-medium">Announcement Details</h3>
            <div className="space-y-2">
              <Label>CTA Link (More Info)</Label>
              <Input type="url" value={formData.ctaLink} onChange={(e) => setFormData({ ...formData, ctaLink: e.target.value })} placeholder="https://..." />
            </div>
          </div>
        );
      case "forum":
        return null; // Forum posts have no extra fields
      case "jobs":
        return (
          <div className="space-y-4 p-4 bg-muted/20 rounded-lg">
            <h3 className="font-medium">Job Details</h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Job Type</Label>
                <Select value={formData.jobType} onValueChange={(v) => setFormData({ ...formData, jobType: v })}>
                  <SelectTrigger><SelectValue placeholder="Select type" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="full_time">Full-time</SelectItem>
                    <SelectItem value="part_time">Part-time</SelectItem>
                    <SelectItem value="contract">Contract</SelectItem>
                    <SelectItem value="internship">Internship</SelectItem>
                    <SelectItem value="looking_for_partner">Looking for Partner</SelectItem>
                    <SelectItem value="volunteering">Volunteering</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Work Mode</Label>
                <Select value={formData.workMode} onValueChange={(v) => setFormData({ ...formData, workMode: v })}>
                  <SelectTrigger><SelectValue placeholder="Select mode" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="onsite">On-site</SelectItem>
                    <SelectItem value="remote">Remote</SelectItem>
                    <SelectItem value="hybrid">Hybrid</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Salary Min (USD/year)</Label>
                <Input type="number" value={formData.salaryRangeUSDMin} onChange={(e) => setFormData({ ...formData, salaryRangeUSDMin: e.target.value })} placeholder="e.g., 50000" />
              </div>
              <div className="space-y-2">
                <Label>Salary Max (USD/year)</Label>
                <Input type="number" value={formData.salaryRangeUSDMax} onChange={(e) => setFormData({ ...formData, salaryRangeUSDMax: e.target.value })} placeholder="e.g., 80000" />
              </div>
              <div className="space-y-2">
                <Label>Application Link</Label>
                <Input type="url" value={formData.ctaLink} onChange={(e) => setFormData({ ...formData, ctaLink: e.target.value })} placeholder="https://..." />
              </div>
              <div className="space-y-2">
                <Label>Application Deadline</Label>
                <Input type="date" value={formData.applicationDeadline} onChange={(e) => setFormData({ ...formData, applicationDeadline: e.target.value })} />
              </div>
            </div>
          </div>
        );
      default:
        return null;
    }
  };

  const categories: ListingCategory[] = ["goods", "services", "events", "jobs", "announcements", "forum"];
  const currentCategoryConfig = formData.category ? CATEGORIES[formData.category] : null;
  const bgTheme = currentCategoryConfig?.formColors.bg || "bg-accent/30";

  return (
    <>
      <SEOHead title="Share a Note" description="Submit a free note to the .Place community marketplace for Próspera and Roatán — share goods, services, jobs, events, or announcements." canonical={`${SITE_URL}/submit`} />
      <div className={`min-h-screen flex flex-col transition-colors duration-300 ${bgTheme}`}>
        <Header activeCategory={formData.category || undefined} />
        <main className="container mx-auto px-4 py-8 flex-1">
        {/* Visible h1 for SEO/a11y — the Card uses CardTitle (a div) so we need a real heading here. */}
        <h1 className="sr-only">Submit a Note to .Place</h1>
        <h2 className="sr-only">Submission form</h2>
        <Card className="max-w-2xl mx-auto">
          <CardHeader>
            <CardTitle className="text-2xl">Submit a Note</CardTitle>
            <CardDescription>Fill out the form below. Your note will appear after admin approval.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Category selector */}
              <div className="space-y-3">
                <Label className="text-base font-medium">What are you sharing? *</Label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {categories.map((cat) => {
                    const catConfig = CATEGORIES[cat];
                    const isSelected = formData.category === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setFormData({ ...formData, category: cat })}
                        className={`p-3 rounded-lg border-2 text-sm font-medium transition-all ${
                          isSelected
                            ? `${catConfig.formColors.bg} ${catConfig.formColors.text} border-current`
                            : `bg-card ${catConfig.formColors.border} ${catConfig.formColors.text} opacity-70 hover:opacity-100`
                        }`}
                      >
                        {CATEGORY_LABELS[cat]}
                      </button>
                    );
                  })}
                </div>
                {errors.category && <p className="text-sm text-destructive">{errors.category}</p>}
              </div>

              {formData.category && (
                <>
                  <div className="space-y-2">
                    <Label htmlFor="name">{getNameLabel(formData.category)}</Label>
                    <Input id="name" value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} placeholder={getNamePlaceholder(formData.category)} />
                    {errors.name && <p className="text-sm text-destructive">{errors.name}</p>}
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="shortDescription">Short Description *</Label>
                    <Input id="shortDescription" value={formData.shortDescription} onChange={(e) => setFormData({ ...formData, shortDescription: e.target.value })} placeholder={getShortDescPlaceholder(formData.category)} maxLength={150} />
                    <p className="text-xs text-muted-foreground">{formData.shortDescription.length}/150</p>
                    {errors.shortDescription && <p className="text-sm text-destructive">{errors.shortDescription}</p>}
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="longDescription">Full Description</Label>
                    <Textarea id="longDescription" value={formData.longDescription} onChange={(e) => setFormData({ ...formData, longDescription: e.target.value })} placeholder={getLongDescPlaceholder(formData.category)} rows={4} />
                  </div>

                  {renderCategoryFields()}

                  <div className="space-y-2">
                    <Label htmlFor="location">Location</Label>
                    <Input id="location" value={formData.location} onChange={(e) => setFormData({ ...formData, location: e.target.value })} placeholder="e.g., Próspera – Bitcoin District, Roatán – West End" />
                  </div>

                  {formData.category !== "forum" && (
                    <div className="space-y-2">
                      <Label htmlFor="basePriceUSD">Price (USD)</Label>
                      <Input id="basePriceUSD" type="number" step="0.01" value={formData.basePriceUSD} onChange={(e) => setFormData({ ...formData, basePriceUSD: e.target.value })} placeholder="e.g., 25.00" />
                      {errors.basePriceUSD && <p className="text-sm text-destructive">{errors.basePriceUSD}</p>}
                    </div>
                  )}

                  <div className="space-y-2">
                    <Label htmlFor="tags">Tags (comma-separated)</Label>
                    <Input id="tags" value={formData.tags} onChange={(e) => setFormData({ ...formData, tags: e.target.value })} placeholder={getTagsPlaceholder(formData.category)} />
                  </div>

                  <div className="flex items-center space-x-2">
                    <Checkbox id="acceptsBTC" checked={formData.acceptsBTC} onCheckedChange={(checked) => setFormData({ ...formData, acceptsBTC: checked === true })} />
                    <Label htmlFor="acceptsBTC" className="cursor-pointer">Accepts Bitcoin payments</Label>
                  </div>

                  {/* Contact info */}
                  <div className="space-y-4 p-4 bg-muted/20 rounded-lg">
                    <h3 className="font-medium">Contact Information</h3>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-2">
                        <Label htmlFor="email">Email</Label>
                        <Input id="email" type="email" value={formData.email} onChange={(e) => setFormData({ ...formData, email: e.target.value })} placeholder="you@example.com" />
                        {errors.email && <p className="text-sm text-destructive">{errors.email}</p>}
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="phoneNumber">Phone / WhatsApp</Label>
                        <Input id="phoneNumber" value={formData.phoneNumber} onChange={(e) => setFormData({ ...formData, phoneNumber: e.target.value })} placeholder="+504 1234-5678" />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="website">Website</Label>
                        <Input id="website" type="url" value={formData.website} onChange={(e) => setFormData({ ...formData, website: e.target.value })} placeholder="https://..." />
                        {errors.website && <p className="text-sm text-destructive">{errors.website}</p>}
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="instagram">Instagram</Label>
                        <Input id="instagram" value={formData.instagram} onChange={(e) => setFormData({ ...formData, instagram: e.target.value })} placeholder="@yourhandle" />
                      </div>
                    </div>
                  </div>

                  <Button type="submit" className={`w-full ${currentCategoryConfig ? `${currentCategoryConfig.activeBg}` : ""}`} disabled={isSubmitting}>
                    {isSubmitting ? "Submitting..." : "Submit Note"}
                  </Button>
                </>
              )}
            </form>
          </CardContent>
        </Card>
      </main>
      <Footer />
    </div>
    </>
  );
};

export default Submit;
