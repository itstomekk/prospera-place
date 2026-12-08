/**
 * store.ts — Safe localStorage wrapper with schema versioning.
 *
 * Used for client-only persistence (e.g. email capture flag, seen-listing timestamps).
 * Engagement data (thumbs, comments, likes) is stored in Supabase — NOT here.
 */

const SCHEMA_VERSION = 2;
const SCHEMA_KEY = "agora_schema_version";

/** Initialize/migrate localStorage schema on load */
function initSchema(): void {
  try {
    const currentVersion = localStorage.getItem(SCHEMA_KEY);
    if (!currentVersion || parseInt(currentVersion, 10) < SCHEMA_VERSION) {
      // v2: removed localStorage-based thumbs, comments, comment_likes (migrated to Supabase)
      const legacyKeys = [
        "agora_thumbs", "agora_thumbs_limit", "agora_comments",
        "agora_comment_likes", "agora_user_liked_comments",
        "agora_admin_clicks", "agora_admin_unlocked",
      ];
      legacyKeys.forEach((k) => { try { localStorage.removeItem(k); } catch {} });
      localStorage.setItem(SCHEMA_KEY, String(SCHEMA_VERSION));
    }
  } catch {
    // localStorage unavailable — progressive enhancement, continue silently
  }
}

initSchema();

/** Safely get a JSON value from localStorage */
export function getStore<T>(key: string, fallback: T): T {
  try {
    const stored = localStorage.getItem(key);
    if (stored === null) return fallback;
    return JSON.parse(stored) as T;
  } catch {
    return fallback;
  }
}

/** Safely set a JSON value in localStorage */
export function setStore<T>(key: string, value: T): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/** Safely get a raw string from localStorage */
export function getString(key: string, fallback: string = ""): string {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}

/** Safely set a raw string in localStorage */
export function setString(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

/** Generate a UUID v4 (used for offline fallback IDs) */
export function generateUUID(): string {
  return crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
}

/** Safely parse a date string — returns null if invalid */
export function safeParseDate(dateStr: string | undefined | null): Date | null {
  if (!dateStr) return null;
  try {
    const date = new Date(dateStr);
    return isNaN(date.getTime()) ? null : date;
  } catch {
    return null;
  }
}

/**
 * Storage key constants.
 * Only client-only keys remain here. Engagement data lives in Supabase.
 */
export const STORAGE_KEYS = {
  /** Nickname chosen by the user for comments (pre-verification) */
  USERNAME: "agora_username",
  /** Prefix for feed section caching (sessionStorage) */
  FEED_CACHE_PREFIX: "agora_feed_",
} as const;
