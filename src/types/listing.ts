export type ListingStatus = "pending" | "approved" | "rejected";
export type ListingCategory = "goods" | "services" | "events" | "jobs" | "announcements" | "forum";

// Category-specific enums
export type GoodsCondition = "new" | "used" | "refurbished";
export type GoodsAvailability = "in_stock" | "made_to_order" | "limited" | "pre_order";
export type ServiceMode = "remote" | "onsite" | "hybrid";
export type RateUnit = "per_hour" | "per_day" | "per_project" | "retainer";
export type JobType = "full_time" | "part_time" | "contract" | "internship" | "looking_for_partner" | "volunteering";
export type WorkMode = "onsite" | "remote" | "hybrid";

export interface Listing {
  id: string;
  userId?: string;
  createdAt: string;
  updatedAt: string;
  status: ListingStatus;
  category: ListingCategory;
  name: string;
  shortDescription: string;
  longDescription: string;
  authorName?: string;
  isFeatured?: boolean;
  isSpecial?: boolean; // Special listings have unique background color
  website?: string;
  instagram?: string;
  email?: string;
  phoneNumber?: string;
  location?: string;
  acceptsBTC: boolean;
  tags: string[];
  otherComment?: string;
  basePriceUSD?: number;
  priceSats?: number;
  btcUsdRateAtLastUpdate?: number;

  // GOODS specific
  goodsCondition?: GoodsCondition;
  goodsAvailability?: GoodsAvailability;
  unitLabel?: string;
  shippingOptions?: string;

  // SERVICES specific
  serviceType?: string;
  serviceMode?: ServiceMode;
  rateUnit?: RateUnit;
  minEngagementHours?: number;

  // EVENTS specific
  eventDate?: string;
  eventTime?: string;
  eventEndTime?: string;
  eventHost?: string;
  isRecurring?: boolean;
  recurringPattern?: string;

  // Shared CTA link (events, jobs, announcements)
  ctaLink?: string;

  // JOBS specific
  jobType?: JobType;
  workMode?: WorkMode;
  salaryRangeUSDMin?: number;
  salaryRangeUSDMax?: number;
  applicationDeadline?: string;
}

export interface ListingFormData {
  category: ListingCategory;
  name: string;
  shortDescription: string;
  longDescription: string;
  website?: string;
  instagram?: string;
  email?: string;
  phoneNumber?: string;
  location?: string;
  acceptsBTC: boolean;
  tags: string;
  otherComment?: string;
  basePriceUSD?: number;

  // Category-specific (all optional)
  goodsCondition?: GoodsCondition;
  goodsAvailability?: GoodsAvailability;
  unitLabel?: string;
  shippingOptions?: string;
  serviceType?: string;
  serviceMode?: ServiceMode;
  rateUnit?: RateUnit;
  minEngagementHours?: number;
  eventTime?: string;
  eventEndTime?: string;
  eventHost?: string;
  isRecurring?: boolean;
  recurringPattern?: string;
  ctaLink?: string;
  jobType?: JobType;
  workMode?: WorkMode;
  salaryRangeUSDMin?: number;
  salaryRangeUSDMax?: number;
  applicationDeadline?: string;
}

// Label variants: verbs are the DEFAULT. Switch by clicking the logo 5x quickly
// (or ?labels=nouns / ?labels=verbs). Choice persists in localStorage.
const CATEGORY_LABELS_NOUNS: Record<ListingCategory, string> = {
  goods: "GOODS",
  services: "SERVICES",
  events: "EVENTS",
  jobs: "JOBS",
  announcements: "ANNOUNCEMENTS",
  forum: "FORUM",
};

const CATEGORY_LABELS_VERBS: Record<ListingCategory, string> = {
  goods: "BUY",
  services: "DO",
  events: "EVENTS",
  jobs: "WORK",
  announcements: "ANNOUNCE",
  forum: "TALK",
};

/** Title-case variants used for the category tabs. */
const CATEGORY_TAB_LABELS_NOUNS: Record<ListingCategory, string> = {
  goods: "Goods",
  services: "Services",
  events: "Events",
  jobs: "Jobs",
  announcements: "Announcements",
  forum: "Forum",
};

const CATEGORY_TAB_LABELS_VERBS: Record<ListingCategory, string> = {
  goods: "Buy",
  services: "Do",
  events: "Events",
  jobs: "Work",
  announcements: "Announce",
  forum: "Talk",
};

export type LabelVariant = "verbs" | "nouns";

export function getLabelVariant(): LabelVariant {
  if (typeof window === "undefined") return "verbs";
  const param = new URLSearchParams(window.location.search).get("labels");
  if (param === "verbs" || param === "nouns") {
    localStorage.setItem("label-variant", param);
  }
  return localStorage.getItem("label-variant") === "nouns" ? "nouns" : "verbs";
}

/** Persist the other variant and reload so every label re-renders. */
export function toggleLabelVariant(): LabelVariant {
  const next: LabelVariant = getLabelVariant() === "verbs" ? "nouns" : "verbs";
  localStorage.setItem("label-variant", next);
  window.location.reload();
  return next;
}

const variant = getLabelVariant();

export const CATEGORY_LABELS: Record<ListingCategory, string> =
  variant === "nouns" ? CATEGORY_LABELS_NOUNS : CATEGORY_LABELS_VERBS;

export const CATEGORY_TAB_LABELS: Record<ListingCategory, string> =
  variant === "nouns" ? CATEGORY_TAB_LABELS_NOUNS : CATEGORY_TAB_LABELS_VERBS;


export const GOODS_CONDITION_LABELS: Record<GoodsCondition, string> = {
  new: "New",
  used: "Used",
  refurbished: "Refurbished",
};

export const GOODS_AVAILABILITY_LABELS: Record<GoodsAvailability, string> = {
  in_stock: "In Stock",
  made_to_order: "Made to Order",
  limited: "Limited",
  pre_order: "Pre-order",
};

export const SERVICE_MODE_LABELS: Record<ServiceMode, string> = {
  remote: "Remote",
  onsite: "On-site",
  hybrid: "Hybrid",
};

export const RATE_UNIT_LABELS: Record<RateUnit, string> = {
  per_hour: "per hour",
  per_day: "per day",
  per_project: "per project",
  retainer: "retainer",
};

export const JOB_TYPE_LABELS: Record<JobType, string> = {
  full_time: "Full-time",
  part_time: "Part-time",
  contract: "Contract",
  internship: "Internship",
  looking_for_partner: "Looking for Partner",
  volunteering: "Volunteering",
};

export const WORK_MODE_LABELS: Record<WorkMode, string> = {
  onsite: "On-site",
  remote: "Remote",
  hybrid: "Hybrid",
};
