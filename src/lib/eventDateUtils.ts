/**
 * eventDateUtils.ts — Date helpers for recurring and one-off events.
 *
 * Handles weekly recurrence patterns (e.g. "Every Fri", "weekly"),
 * next-occurrence calculation, and past-event detection.
 */

import { format, nextFriday, nextMonday, nextTuesday, nextWednesday, nextThursday, nextSaturday, nextSunday, isBefore, startOfDay } from "date-fns";
import { Listing } from "@/types/listing";

type DayOfWeek = "Mon" | "Tue" | "Wed" | "Thu" | "Fri" | "Sat" | "Sun";

/**
 * Parse a date string as a *local* date, avoiding the UTC-midnight pitfall.
 * `new Date("2026-04-24")` parses as UTC midnight, which renders as the
 * previous day in negative-UTC timezones. For YYYY-MM-DD strings we build
 * the date in local time so the calendar day is preserved everywhere.
 */
const parseLocalDate = (dateStr: string): Date => {
  const iso = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) {
    return new Date(parseInt(iso[1]), parseInt(iso[2]) - 1, parseInt(iso[3]));
  }
  return new Date(dateStr);
};

/** Maps abbreviated day names to date-fns "next day" functions */
const dayToNextFunction: Record<DayOfWeek, (date: Date) => Date> = {
  Mon: nextMonday,
  Tue: nextTuesday,
  Wed: nextWednesday,
  Thu: nextThursday,
  Fri: nextFriday,
  Sat: nextSaturday,
  Sun: nextSunday,
};

/**
 * Extract day-of-week tokens from a recurrence pattern string.
 * Supports short ("Fri") and full ("Friday") forms, and "weekly" keyword.
 */
const parseDaysFromPattern = (pattern: string): DayOfWeek[] => {
  const dayPatterns: DayOfWeek[] = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const found: DayOfWeek[] = [];

  for (const day of dayPatterns) {
    if (pattern.includes(day)) {
      found.push(day);
    }
  }

  const fullDayMap: Record<string, DayOfWeek> = {
    Monday: "Mon", Tuesday: "Tue", Wednesday: "Wed",
    Thursday: "Thu", Friday: "Fri", Saturday: "Sat", Sunday: "Sun",
  };

  for (const [full, short] of Object.entries(fullDayMap)) {
    if (pattern.includes(full) && !found.includes(short)) {
      found.push(short);
    }
  }

  return found;
};

/**
 * Get the next occurrence date for a (possibly recurring) event.
 * For non-recurring events, returns the original event date.
 */
export const getNextOccurrence = (eventDate: string, recurringPattern?: string): Date => {
  const today = startOfDay(new Date());
  const baseDate = parseLocalDate(eventDate);

  if (!recurringPattern) return baseDate;

  let days = parseDaysFromPattern(recurringPattern);

  // If pattern is generic (e.g. "weekly") with no day name, derive day from the original event date
  if (days.length === 0 && /weekly/i.test(recurringPattern)) {
    const dayNames: DayOfWeek[] = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    days = [dayNames[baseDate.getUTCDay()]];
  }

  if (days.length === 0) return baseDate;

  let nextDate: Date | null = null;
  for (const day of days) {
    const nextFunc = dayToNextFunction[day];
    if (nextFunc) {
      const candidate = nextFunc(today);
      if (!nextDate || isBefore(candidate, nextDate)) {
        nextDate = candidate;
      }
    }
  }

  return nextDate || baseDate;
};

/** Human-readable recurrence label: "Weekly", "2×/week", "Daily", etc. */
export const getRecurrenceLabel = (recurringPattern?: string): string | null => {
  if (!recurringPattern) return null;

  const days = parseDaysFromPattern(recurringPattern);
  if (days.length === 0) return recurringPattern; // Fallback: show raw pattern
  if (days.length === 1) return "Weekly";
  if (days.length === 2) return "2×/week";
  if (days.length >= 5) return "Daily";
  return `${days.length}×/week`;
};

/** Check if a one-off event is in the past. Recurring events are never "past". */
export const isEventPast = (listing: Listing): boolean => {
  const today = startOfDay(new Date());
  if (!listing.eventDate) return false;
  if (listing.isRecurring && listing.recurringPattern) return false;
  const eventDateParsed = startOfDay(parseLocalDate(listing.eventDate));
  return isBefore(eventDateParsed, today);
};

/**
 * Format an event time string for display.
 * Accepts:
 *  - Plain time strings ("7:00 PM", "19:00") → returned as-is
 *  - ISO timestamps ("2026-09-03T09:00:00Z") → returns just "HH:mm" in local time
 *  - Empty/undefined → returns ""
 */
export const formatEventTime = (eventTime?: string | null): string => {
  if (!eventTime) return "";
  const trimmed = eventTime.trim();
  // ISO timestamp detection
  if (/^\d{4}-\d{2}-\d{2}T/.test(trimmed)) {
    const d = new Date(trimmed);
    if (!isNaN(d.getTime())) {
      return format(d, "HH:mm");
    }
  }
  return trimmed;
};

/** Format the next event date for display (e.g. "Thu, Mar 27") */
export const formatNextEventDate = (listing: Listing): string => {
  if (!listing.eventDate) return "";
  if (listing.isRecurring && listing.recurringPattern) {
    const nextDate = getNextOccurrence(listing.eventDate, listing.recurringPattern);
    return format(nextDate, "EEE, MMM d");
  }
  return format(parseLocalDate(listing.eventDate), "EEE, MMM d");
};
