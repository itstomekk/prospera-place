-- D1 schema for prospera.place (migrated from Lovable Cloud / Supabase, 2026-12).
-- Column names match the old Postgres tables so the frontend keeps reading the same row shape.
-- Types: uuid/text/timestamptz -> TEXT (ISO 8601, UTC "Z"), boolean -> INTEGER 0/1,
-- numeric -> REAL, text[] (listings.tags) -> JSON array in TEXT.

CREATE TABLE IF NOT EXISTS profiles (
  id TEXT PRIMARY KEY,                 -- old Supabase auth user id (kept so content stays linked)
  username TEXT,
  email TEXT,                          -- lower-case; magic-link login finds the profile by email
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS profiles_email ON profiles (email);

CREATE TABLE IF NOT EXISTS user_roles (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'moderator', 'user')),
  UNIQUE (user_id, role)
);

CREATE TABLE IF NOT EXISTS captured_emails (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS listings (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  category TEXT NOT NULL CHECK (category IN ('goods', 'services', 'events', 'jobs', 'announcements', 'forum')),
  is_featured INTEGER NOT NULL DEFAULT 0,
  name TEXT NOT NULL,
  short_description TEXT NOT NULL,
  long_description TEXT,
  website TEXT,
  instagram TEXT,
  email TEXT,
  phone_number TEXT,
  accepts_btc INTEGER NOT NULL DEFAULT 0,
  tags TEXT,
  location TEXT,
  base_price_usd REAL,
  price_sats INTEGER,
  btc_usd_rate_at_last_update REAL,
  goods_condition TEXT,
  goods_availability TEXT,
  unit_label TEXT,
  shipping_options TEXT,
  service_type TEXT,
  service_mode TEXT,
  rate_unit TEXT,
  min_engagement_hours INTEGER,
  event_time TEXT,
  event_host TEXT,
  is_recurring INTEGER NOT NULL DEFAULT 0,
  recurring_pattern TEXT,
  cta_link TEXT,
  job_type TEXT,
  work_mode TEXT,
  salary_range_usd_min INTEGER,
  salary_range_usd_max INTEGER,
  application_deadline TEXT,
  is_special INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  event_end_time TEXT,
  author_name TEXT,
  event_date TEXT
);
CREATE INDEX IF NOT EXISTS listings_status_created ON listings (status, created_at);
CREATE INDEX IF NOT EXISTS listings_category_status ON listings (category, status, event_date);
CREATE INDEX IF NOT EXISTS listings_user ON listings (user_id);

CREATE TABLE IF NOT EXISTS comments (
  id TEXT PRIMARY KEY,
  listing_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  author TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS comments_listing ON comments (listing_id, created_at);

CREATE TABLE IF NOT EXISTS comment_likes (
  id TEXT PRIMARY KEY,
  comment_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (comment_id, user_id)
);

-- No unique (listing_id, user_id): admins may stack thumbs (old "sudo" mode).
CREATE TABLE IF NOT EXISTS listing_thumbs (
  id TEXT PRIMARY KEY,
  listing_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS thumbs_listing_user ON listing_thumbs (listing_id, user_id);
CREATE INDEX IF NOT EXISTS thumbs_user ON listing_thumbs (user_id);

-- Magic-link / 6-digit code login. Only SHA-256 hashes are stored.
CREATE TABLE IF NOT EXISTS auth_tokens (
  token_hash TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  expires_at INTEGER NOT NULL,         -- epoch ms
  used_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS auth_tokens_email ON auth_tokens (email, created_at);

-- New image uploads (R2 is not enabled on the account). Capped at 1.5 MB per file in the API.
CREATE TABLE IF NOT EXISTS uploads (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  content_type TEXT NOT NULL,
  size INTEGER NOT NULL,
  bytes BLOB NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS uploads_user ON uploads (user_id, created_at);

-- Fixed-window rate limits (key = action + hashed client or email).
CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL
);
