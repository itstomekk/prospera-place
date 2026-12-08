import { Listing } from "@/types/listing";

/** Maps a raw `listings` database row into the frontend Listing shape. */
export function mapRowToListing(row: any): Listing {
  return {
    id: row.id,
    userId: row.user_id ?? undefined,
    createdAt: row.created_at ?? new Date().toISOString(),
    updatedAt: row.updated_at ?? new Date().toISOString(),
    status: row.status ?? "approved",
    category: row.category,
    name: row.name,
    shortDescription: row.short_description,
    longDescription: row.long_description ?? "",
    authorName: row.author_name,
    isFeatured: row.is_featured ?? false,
    isSpecial: row.is_special ?? false,
    website: row.website,
    instagram: row.instagram,
    email: row.email,
    phoneNumber: row.phone_number,
    location: row.location,
    acceptsBTC: row.accepts_btc ?? false,
    tags: row.tags ?? [],
    basePriceUSD: row.base_price_usd,
    priceSats: row.price_sats,
    btcUsdRateAtLastUpdate: row.btc_usd_rate_at_last_update,
    // Goods
    goodsCondition: row.goods_condition,
    goodsAvailability: row.goods_availability,
    unitLabel: row.unit_label,
    shippingOptions: row.shipping_options,
    // Services
    serviceType: row.service_type,
    serviceMode: row.service_mode,
    rateUnit: row.rate_unit,
    minEngagementHours: row.min_engagement_hours,
    // Events
    eventDate: row.event_date,
    eventTime: row.event_time,
    eventEndTime: row.event_end_time,
    eventHost: row.event_host,
    isRecurring: row.is_recurring ?? false,
    recurringPattern: row.recurring_pattern,
    // Shared
    ctaLink: row.cta_link,
    // Jobs
    jobType: row.job_type,
    workMode: row.work_mode,
    salaryRangeUSDMin: row.salary_range_usd_min,
    salaryRangeUSDMax: row.salary_range_usd_max,
    applicationDeadline: row.application_deadline,
  };
}
