// Shared helpers for the Pages Functions under functions/api.
export interface Env {
  DB: D1Database;
  AI?: Ai;
  // Signs the session cookie (Pages secret). Without it every login answers 500.
  SESSION_SECRET?: string;
  // Admin password login for /admin until email login works (Pages secret).
  ADMIN_PASSWORD?: string;
  // Optional email sending through the Resend HTTP API. Absent key = skip and log.
  RESEND_API_KEY?: string;
  EMAIL_FROM?: string; // e.g. ".Place <login@prospera.place>"
  // Workers AI text model for /api/admin/parse-listings (plain var in wrangler.toml).
  AI_MODEL?: string;
}

export type Ctx = EventContext<Env, string, unknown>;

export const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });

export const err = (status: number, error: string, extra: Record<string, unknown> = {}) =>
  json({ error, ...extra }, status);

export const nowIso = () => new Date().toISOString();
export const uuid = () => crypto.randomUUID();
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const EMAIL_RE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;

const enc = new TextEncoder();

export function hex(buf: ArrayBuffer): string {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function sha256(s: string): Promise<string> {
  return hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
}

export async function hmac(secret: string, msg: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, enc.encode(msg)));
}

export function safeEqual(a: string, b: string): boolean {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

export function randomHex(bytes: number): string {
  const b = new Uint8Array(bytes);
  crypto.getRandomValues(b);
  return [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
}

export async function readJson<T = Record<string, unknown>>(request: Request): Promise<T | null> {
  try {
    const v = await request.json();
    return v && typeof v === 'object' ? (v as T) : null;
  } catch {
    return null;
  }
}

// ── Sessions ────────────────────────────────────────────────────────────────
// Cookie value: <userId>.<expiresMs>.<hmac(userId.expiresMs)>. HttpOnly, SameSite=Lax.
export const SESSION_COOKIE = 'pp_session';
const SESSION_TTL_MS = 30 * 24 * 3600_000;

export async function sessionCookie(env: Env, userId: string, request: Request): Promise<string> {
  const exp = Date.now() + SESSION_TTL_MS;
  const payload = `${userId}.${exp}`;
  const sig = await hmac(env.SESSION_SECRET!, payload);
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return `${SESSION_COOKIE}=${payload}.${sig}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_TTL_MS / 1000}${secure}`;
}

export function clearSessionCookie(request: Request): string {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`;
}

function readCookie(request: Request, name: string): string | null {
  const raw = request.headers.get('cookie') || '';
  for (const part of raw.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return v.join('=');
  }
  return null;
}

export interface SessionUser {
  id: string;
  email: string | null;
  username: string | null;
  isAdmin: boolean;
}

export async function getUser(request: Request, env: Env): Promise<SessionUser | null> {
  const c = readCookie(request, SESSION_COOKIE);
  if (!c || !env.SESSION_SECRET) return null;
  const parts = c.split('.');
  if (parts.length !== 3) return null;
  const [uid, exp, sig] = parts;
  if (!UUID_RE.test(uid) || !/^\d+$/.test(exp) || Number(exp) < Date.now()) return null;
  if (!safeEqual(sig, await hmac(env.SESSION_SECRET, `${uid}.${exp}`))) return null;
  const row = await env.DB.prepare(
    `SELECT p.id, p.email, p.username,
       EXISTS (SELECT 1 FROM user_roles r WHERE r.user_id = p.id AND r.role = 'admin') AS is_admin
     FROM profiles p WHERE p.id = ?`,
  )
    .bind(uid)
    .first<{ id: string; email: string | null; username: string | null; is_admin: number }>();
  if (!row) return null;
  return { id: row.id, email: row.email, username: row.username, isAdmin: !!row.is_admin };
}

/** Author name the old Postgres triggers set for non-admin users. */
export function displayName(u: SessionUser): string {
  const name = (u.username || '').trim();
  if (name) return name;
  const prefix = (u.email || '').split('@')[0];
  return prefix || 'Anonymous';
}

// ── Rate limiting (fixed window, stored in D1) ─────────────────────────────
export async function rateLimited(env: Env, key: string, max: number, windowMs: number): Promise<boolean> {
  const now = Date.now();
  const row = await env.DB.prepare('SELECT window_start, count FROM rate_limits WHERE key = ?')
    .bind(key)
    .first<{ window_start: number; count: number }>();
  if (!row || now - row.window_start > windowMs) {
    await env.DB.prepare(
      'INSERT INTO rate_limits (key, window_start, count) VALUES (?, ?, 1) ON CONFLICT(key) DO UPDATE SET window_start = excluded.window_start, count = 1',
    )
      .bind(key, now)
      .run();
    return false;
  }
  if (row.count >= max) return true;
  await env.DB.prepare('UPDATE rate_limits SET count = count + 1 WHERE key = ?').bind(key).run();
  return false;
}

export async function clientKey(request: Request, env: Env): Promise<string> {
  const ip = request.headers.get('cf-connecting-ip') || 'local';
  return (await sha256(`${env.SESSION_SECRET || 'x'}:${ip}`)).slice(0, 24);
}

// ── Listings ───────────────────────────────────────────────────────────────
export const CATEGORIES = new Set(['goods', 'services', 'events', 'jobs', 'announcements', 'forum']);
export const STATUSES = new Set(['pending', 'approved', 'rejected']);
const BOOL_FIELDS = new Set(['is_featured', 'accepts_btc', 'is_recurring', 'is_special']);
const NUM_FIELDS = new Set(['base_price_usd', 'btc_usd_rate_at_last_update']);
const INT_FIELDS = new Set(['price_sats', 'min_engagement_hours', 'salary_range_usd_min', 'salary_range_usd_max']);
const DATE_FIELDS = new Set(['event_date', 'application_deadline']);

// Columns a client may write, with text length caps (same caps as the old sudo-api).
export const LISTING_FIELDS: Record<string, number> = {
  name: 200, category: 20, short_description: 2000, long_description: 20000, author_name: 100,
  is_featured: 0, is_special: 0, status: 10, website: 500, instagram: 200, email: 320, phone_number: 50,
  location: 200, accepts_btc: 0, tags: 0, base_price_usd: 0, price_sats: 0, btc_usd_rate_at_last_update: 0,
  goods_condition: 50, goods_availability: 50, unit_label: 50, shipping_options: 500, service_type: 100,
  service_mode: 50, rate_unit: 50, min_engagement_hours: 0, event_date: 10, event_time: 50, event_end_time: 50,
  event_host: 200, is_recurring: 0, recurring_pattern: 200, cta_link: 500, job_type: 50, work_mode: 50,
  salary_range_usd_min: 0, salary_range_usd_max: 0, application_deadline: 10,
};

/** Validate and normalise a partial listing payload. Returns [fields, error]. */
export function cleanListing(input: Record<string, unknown>): [Record<string, unknown>, string | null] {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input)) {
    if (!(k in LISTING_FIELDS)) continue; // unknown columns are dropped, like the old sudo-api
    if (v === null || v === undefined || v === '') {
      out[k] = BOOL_FIELDS.has(k) ? 0 : null;
      continue;
    }
    if (BOOL_FIELDS.has(k)) out[k] = v === true || v === 1 || v === 'true' ? 1 : 0;
    else if (NUM_FIELDS.has(k) || INT_FIELDS.has(k)) {
      const n = Number(v);
      if (!Number.isFinite(n)) return [out, `${k} must be a number`];
      out[k] = INT_FIELDS.has(k) ? Math.round(n) : n;
    } else if (k === 'tags') {
      if (!Array.isArray(v)) return [out, 'tags must be an array'];
      out[k] = JSON.stringify(v.filter((t) => typeof t === 'string').map((t) => t.trim().slice(0, 60)).filter(Boolean).slice(0, 30));
    } else {
      if (typeof v !== 'string') return [out, `${k} must be a string`];
      const s = v.trim();
      if (s.length > LISTING_FIELDS[k]) return [out, `${k} is too long (max ${LISTING_FIELDS[k]})`];
      if (DATE_FIELDS.has(k) && !/^\d{4}-\d{2}-\d{2}$/.test(s)) return [out, `${k} must be YYYY-MM-DD`];
      out[k] = s;
    }
  }
  if ('category' in out && !CATEGORIES.has(String(out.category))) return [out, 'invalid category'];
  if ('status' in out && !STATUSES.has(String(out.status))) return [out, 'invalid status'];
  for (const k of ['name', 'short_description', 'category']) {
    if (k in out && !out[k]) return [out, `${k} is required`];
  }
  return [out, null];
}

/** D1 row -> the JSON shape PostgREST returned (booleans, tags array, numbers). */
export function listingOut(r: Record<string, unknown>): Record<string, unknown> {
  const o: Record<string, unknown> = { ...r };
  for (const k of BOOL_FIELDS) o[k] = !!r[k];
  try {
    o.tags = r.tags ? JSON.parse(String(r.tags)) : [];
  } catch {
    o.tags = [];
  }
  return o;
}

export async function insertRow(env: Env, table: string, row: Record<string, unknown>) {
  const cols = Object.keys(row);
  const sql = `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`;
  return env.DB.prepare(sql).bind(...cols.map((c) => row[c] as unknown)).run();
}

export function updateStmt(env: Env, table: string, id: string, fields: Record<string, unknown>) {
  const cols = Object.keys(fields);
  return env.DB.prepare(`UPDATE ${table} SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`).bind(
    ...cols.map((c) => fields[c] as unknown),
    id,
  );
}
