/**
 * formatters.ts — Number and date formatting utilities.
 *
 * All formatters are pure functions, safe for server or client use.
 */

/** Format a sats amount with locale-aware thousands separator */
export function formatSats(sats: number): string {
  return sats.toLocaleString("en-US");
}

/** Format a USD amount to 2 decimal places */
export function formatUSD(amount: number): string {
  return amount.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/** Format an ISO timestamp to a locale date+time string (e.g. "Mar 26, 2026, 10:00 AM") */
export function formatDateTime(isoString: string): string {
  return new Date(isoString).toLocaleString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Format an ISO timestamp in Honduras timezone (UTC-6), compact form */
export function formatDateTimeHonduras(isoString: string): string {
  const date = new Date(isoString);
  return date.toLocaleString("en-US", {
    timeZone: "America/Tegucigalpa",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

/** Truncate a string with "..." suffix if it exceeds maxLength */
export function truncate(str: string, maxLength: number): string {
  if (str.length <= maxLength) return str;
  return str.slice(0, maxLength) + "...";
}
