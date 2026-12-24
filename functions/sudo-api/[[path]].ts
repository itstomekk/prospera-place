/**
 * /sudo-api/* — port of the old `sudo-api` Supabase edge function, for the Agora automation.
 * Drop-in: same paths, bodies, answers and auth header. Only the base URL and the key change:
 *   old base  https://cwhrvvqpkmqcdkpyqktv.supabase.co/functions/v1/sudo-api
 *   new base  https://prospera-place.pages.dev/sudo-api   (https://prospera.place/sudo-api after cutover)
 *
 * Auth: header `x-sudo-key: <SUDO_API_KEY>` (Pages secret) on every route. Two deliberate differences:
 *   - /like no longer accepts the old `?key=` URL parameter (its value was public in the old source).
 *   - /admin-update only writes allowlisted columns (see ADMIN_COLUMNS); unknown columns answer 400.
 * Other differences, all from the new storage: /upload caps files at 1.5 MB (was 6 MB) and stores them in D1;
 * a missing listing or comment answers 404 where Postgres used to answer 500.
 *
 *   POST   /sudo-api/listing          {category, name, short_description, ...listing fields, image_url?} -> {id}
 *   DELETE /sudo-api/listing          {id} or ?id=  -> {ok, id}   (also removes its comments, likes, thumbs)
 *   POST   /sudo-api/listing-update   {id, fields:{..., image_url?}} -> updated listing row
 *   POST   /sudo-api/admin-update     {table:"listings"|"comments", id, fields:{...}} -> updated row
 *   POST   /sudo-api/comment          {listing_id, author, content} -> {id}
 *   DELETE /sudo-api/comment          ?id=<uuid> | ?listing=<uuid>&author=<s>&content_prefix=<s>
 *                                     -> {ok, id, deleted} | 404 | 409 {error:"ambiguous", count, ids}
 *   POST   /sudo-api/upload           multipart `file` or JSON {filename, content_base64, content_type} -> {url}
 *   GET|POST /sudo-api/like           listing=<uuid or exact name>, count=1..100, user_id? -> {ok, listing_id, added}
 * `image_url` is appended to long_description on its own line (the page renders image URLs inline).
 */
import {
  type Env, LISTING_FIELDS, MAX_UPLOAD, UUID_RE, clientKey, cleanListing, insertRow, listingOut, nowIso,
  rateLimited, safeEqual, sha256, storeUpload, updateStmt, uuid,
} from '../../server/lib';

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type, x-sudo-key',
  'access-control-allow-methods': 'GET, POST, DELETE, OPTIONS',
};

// Curator account: every sudo-created listing, comment and default thumb is attributed to it (same id as before).
const CURATOR_USER_ID = '16dffc62-335f-4838-bdcf-e77b617845e3';

const ALLOWED_CATEGORIES = ['goods', 'services', 'events', 'jobs', 'announcements', 'forum'];

// Listing columns the old function accepted; anything else is dropped silently, like before.
const ALLOWED_LISTING_FIELDS = new Set([
  'name', 'category', 'short_description', 'long_description', 'author_name', 'is_featured', 'is_special', 'status',
  'website', 'instagram', 'email', 'phone_number', 'location', 'accepts_btc', 'tags', 'base_price_usd', 'price_sats',
  'goods_condition', 'goods_availability', 'unit_label', 'shipping_options', 'service_type', 'service_mode',
  'rate_unit', 'min_engagement_hours', 'event_date', 'event_time', 'event_end_time', 'event_host', 'is_recurring',
  'recurring_pattern', 'cta_link', 'job_type', 'work_mode', 'salary_range_usd_min', 'salary_range_usd_max',
  'application_deadline',
]);

// Old per-field caps: longer text is cut, not rejected.
const TEXT_CAPS: Record<string, number> = {
  name: 200, short_description: 500, long_description: 20000, author_name: 100, website: 500, instagram: 200,
  email: 320, phone_number: 50, location: 200, unit_label: 50, shipping_options: 500, service_type: 100,
  event_time: 50, event_end_time: 50, event_host: 200, recurring_pattern: 200, cta_link: 500,
};

// admin-update allowlist (the old function passed any column through).
const ADMIN_COLUMNS: Record<string, Set<string>> = {
  listings: new Set([...Object.keys(LISTING_FIELDS), 'created_at', 'user_id']),
  comments: new Set(['author', 'content', 'created_at', 'user_id', 'listing_id']),
};

const COMMENT_AUTHOR_CAP = 100;
const COMMENT_CONTENT_CAP = 5000;
const UPLOAD_MIME: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

const ALLOWED_METHODS: Record<string, string[]> = {
  like: ['GET', 'POST'],
  listing: ['POST', 'DELETE'],
  'listing-update': ['POST'],
  'admin-update': ['POST'],
  comment: ['POST', 'DELETE'],
  upload: ['POST'],
};

class HttpError extends Error {
  constructor(public status: number, public body: Record<string, unknown>) {
    super(String(body.error));
  }
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'content-type': 'application/json', 'cache-control': 'no-store' } });

async function readParams(request: Request): Promise<Record<string, any>> {
  const params: Record<string, any> = {};
  new URL(request.url).searchParams.forEach((v, k) => (params[k] = v));
  const ct = request.headers.get('content-type') || '';
  if ((request.method === 'POST' || request.method === 'DELETE') && !ct.includes('multipart/form-data')) {
    try {
      const body = await request.clone().json();
      if (body && typeof body === 'object') Object.assign(params, body);
    } catch {
      /* not JSON: ignore, like before */
    }
  }
  return params;
}

/** Old sanitizer (allowlist, comma tags, cut to caps), then the shared validator (types, dates, safe links). */
function sanitizeListing(input: Record<string, any>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input)) {
    if (!ALLOWED_LISTING_FIELDS.has(k) || v === undefined) continue;
    if (k === 'tags' && typeof v === 'string') out[k] = v.split(',').map((t) => t.trim()).filter(Boolean);
    else if (typeof v === 'string' && TEXT_CAPS[k]) out[k] = v.slice(0, TEXT_CAPS[k]);
    else if ((k === 'event_date' || k === 'application_deadline') && typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v)) {
      out[k] = v.slice(0, 10); // Postgres `date` accepted a full timestamp
    } else out[k] = v;
  }
  const [clean, problem] = cleanListing(out);
  if (problem) throw new HttpError(400, { error: problem });
  return clean;
}

function mergeImageUrl(row: Record<string, unknown>, imageUrl: unknown) {
  if (typeof imageUrl !== 'string' || !imageUrl.trim()) return;
  const url = imageUrl.trim();
  if (!/^https?:\/\//i.test(url) || /[\s<>"]/.test(url)) throw new HttpError(400, { error: 'image_url must be an http(s) URL' });
  const prev = typeof row.long_description === 'string' ? row.long_description : '';
  row.long_description = (prev ? `${prev}\n\n${url}` : url).slice(0, TEXT_CAPS.long_description);
}

function badCategory(c: unknown) {
  return new HttpError(400, { error: `Invalid category. Allowed: ${ALLOWED_CATEGORIES.join(', ')}` });
}

async function deleteListing(env: Env, id: string) {
  await env.DB.batch([
    env.DB.prepare('DELETE FROM comment_likes WHERE comment_id IN (SELECT id FROM comments WHERE listing_id = ?)').bind(id),
    env.DB.prepare('DELETE FROM comments WHERE listing_id = ?').bind(id),
    env.DB.prepare('DELETE FROM listing_thumbs WHERE listing_id = ?').bind(id),
    env.DB.prepare('DELETE FROM listings WHERE id = ?').bind(id),
  ]);
}

async function deleteComment(env: Env, id: string) {
  const row = await env.DB.prepare('SELECT * FROM comments WHERE id = ?').bind(id).first();
  if (!row) return null;
  await env.DB.batch([
    env.DB.prepare('DELETE FROM comment_likes WHERE comment_id = ?').bind(id),
    env.DB.prepare('DELETE FROM comments WHERE id = ?').bind(id),
  ]);
  return row;
}

function decodeBase64(b64: string): Uint8Array {
  const bin = atob(b64.replace(/^data:[^;]+;base64,/, ''));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function handle(request: Request, env: Env, action: string, params: Record<string, any>): Promise<Response> {
  const origin = new URL(request.url).origin;

  // ---------- LIKE ----------
  if (action === 'like') {
    const ref = String(params.listing ?? '').trim();
    const count = Math.min(Math.max(parseInt(String(params.count ?? '1'), 10) || 1, 1), 100);
    if (!ref) return json({ error: "Missing 'listing' (uuid or name)" }, 400);
    const found = UUID_RE.test(ref)
      ? await env.DB.prepare('SELECT id FROM listings WHERE id = ?').bind(ref.toLowerCase()).first<{ id: string }>()
      : await env.DB.prepare('SELECT id FROM listings WHERE lower(name) = lower(?) LIMIT 1').bind(ref).first<{ id: string }>();
    if (!found) return json({ error: `Listing not found: ${ref}` }, 404);
    const userId = params.user_id ? String(params.user_id) : CURATOR_USER_ID;
    if (!UUID_RE.test(userId)) return json({ error: "Invalid 'user_id': must be a UUID" }, 400);
    const t = nowIso();
    await env.DB.batch(
      Array.from({ length: count }, () =>
        env.DB.prepare('INSERT INTO listing_thumbs (id, listing_id, user_id, created_at) VALUES (?, ?, ?, ?)').bind(uuid(), found.id, userId, t),
      ),
    );
    return json({ ok: true, listing_id: found.id, added: count });
  }

  // ---------- LISTING DELETE ----------
  if (action === 'listing' && request.method === 'DELETE') {
    const id = params.id ? String(params.id) : '';
    if (!id) return json({ error: "Missing 'id'" }, 400);
    if (!UUID_RE.test(id)) return json({ error: "Invalid 'id': must be a UUID" }, 400);
    await deleteListing(env, id);
    return json({ ok: true, id });
  }

  // ---------- ADMIN UPDATE (allowlisted columns) ----------
  if (action === 'admin-update') {
    const table = params.table ? String(params.table) : '';
    const id = params.id ? String(params.id) : '';
    const fields =
      params.fields && typeof params.fields === 'object' && !Array.isArray(params.fields) ? (params.fields as Record<string, any>) : null;
    if (!ADMIN_COLUMNS[table]) return json({ error: "Invalid 'table'. Allowed: listings, comments" }, 400);
    if (!id) return json({ error: "Missing 'id'" }, 400);
    if (!fields || Object.keys(fields).length === 0) return json({ error: "Missing 'fields' object" }, 400);
    const rejected = Object.keys(fields).filter((k) => !ADMIN_COLUMNS[table].has(k));
    if (rejected.length) {
      return json({ error: `Column(s) not allowed: ${rejected.join(', ')}`, allowed: [...ADMIN_COLUMNS[table]] }, 400);
    }
    const patch: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(fields)) {
      if (k === 'created_at') {
        const t = Date.parse(String(v));
        if (!Number.isFinite(t)) return json({ error: 'created_at must be an ISO 8601 timestamp' }, 400);
        patch[k] = new Date(t).toISOString();
      } else if (k === 'user_id' || k === 'listing_id') {
        if (typeof v !== 'string' || !UUID_RE.test(v)) return json({ error: `${k} must be a UUID` }, 400);
        patch[k] = v.toLowerCase();
      } else if (table === 'comments') {
        if (typeof v !== 'string' || !v.trim()) return json({ error: `${k} must be a non-empty string` }, 400);
        patch[k] = v.slice(0, k === 'author' ? COMMENT_AUTHOR_CAP : COMMENT_CONTENT_CAP);
      }
    }
    if (table === 'listings') {
      const listingPart = Object.fromEntries(Object.entries(fields).filter(([k]) => k in LISTING_FIELDS));
      const [clean, problem] = cleanListing(listingPart);
      if (problem) return json({ error: problem }, 400);
      Object.assign(patch, clean);
      patch.updated_at = nowIso(); // the old Postgres trigger always set it
    }
    const res = await updateStmt(env, table, id, patch).run();
    if (!res.meta.changes) return json({ error: 'not found', id }, 404);
    const row = await env.DB.prepare(`SELECT * FROM ${table} WHERE id = ?`).bind(id).first<Record<string, unknown>>();
    return json(table === 'listings' ? listingOut(row!) : row);
  }

  // ---------- LISTING CREATE ----------
  if (action === 'listing') {
    if (!params.name || !params.category || !params.short_description) {
      return json({ error: 'Required: name, category, short_description' }, 400);
    }
    if (!ALLOWED_CATEGORIES.includes(String(params.category))) throw badCategory(params.category);
    const row = sanitizeListing(params);
    mergeImageUrl(row, params.image_url);
    const t = nowIso();
    const id = uuid();
    await insertRow(env, 'listings', { id, ...row, status: 'approved', user_id: CURATOR_USER_ID, created_at: t, updated_at: t });
    return json({ id });
  }

  // ---------- LISTING UPDATE ----------
  if (action === 'listing-update') {
    const id = params.id ? String(params.id) : '';
    const fields = params.fields && typeof params.fields === 'object' ? (params.fields as Record<string, any>) : null;
    if (!id) return json({ error: "Missing 'id'" }, 400);
    if (!fields) return json({ error: "Missing 'fields' object" }, 400);
    if (fields.category && !ALLOWED_CATEGORIES.includes(String(fields.category))) throw badCategory(fields.category);
    const cur = await env.DB.prepare('SELECT long_description FROM listings WHERE id = ?').bind(id).first<{ long_description: string | null }>();
    if (!cur) return json({ error: 'not found', id }, 404);
    const patch = sanitizeListing(fields);
    if (typeof fields.image_url === 'string' && fields.image_url.trim()) {
      if (typeof patch.long_description !== 'string') patch.long_description = cur.long_description ?? '';
      mergeImageUrl(patch, fields.image_url);
    }
    if (Object.keys(patch).length === 0) return json({ error: 'No valid fields to update' }, 400);
    patch.updated_at = nowIso();
    await updateStmt(env, 'listings', id, patch).run();
    const row = await env.DB.prepare('SELECT * FROM listings WHERE id = ?').bind(id).first<Record<string, unknown>>();
    return json(listingOut(row!));
  }

  // ---------- COMMENT DELETE ----------
  if (action === 'comment' && request.method === 'DELETE') {
    const id = params.id ? String(params.id).trim() : '';
    if (id) {
      if (!UUID_RE.test(id)) return json({ error: "Invalid 'id': must be a UUID" }, 400);
      const deleted = await deleteComment(env, id);
      if (!deleted) return json({ error: 'comment not found', id }, 404);
      return json({ ok: true, id, deleted });
    }
    const listing = params.listing ? String(params.listing).trim() : '';
    const author = params.author ? String(params.author) : '';
    const prefix = params.content_prefix ? String(params.content_prefix) : '';
    if (!listing || !author || !prefix) {
      return json({ error: "Provide 'id', or all of 'listing', 'author' and 'content_prefix'" }, 400);
    }
    if (!UUID_RE.test(listing)) return json({ error: "Invalid 'listing': must be a UUID" }, 400);
    // substr() compares the prefix literally and case-sensitively, like the old LIKE with escaped wildcards.
    const { results } = await env.DB.prepare(
      'SELECT id FROM comments WHERE listing_id = ? AND author = ? AND substr(content, 1, length(?3)) = ?3',
    )
      .bind(listing, author, prefix)
      .all<{ id: string }>();
    if (!results.length) return json({ error: 'comment not found', listing, author }, 404);
    if (results.length > 1) return json({ error: 'ambiguous', count: results.length, ids: results.map((r) => r.id) }, 409);
    const deleted = await deleteComment(env, results[0].id);
    if (!deleted) return json({ error: 'comment not found', id: results[0].id }, 404);
    return json({ ok: true, id: results[0].id, deleted });
  }

  // ---------- COMMENT CREATE ----------
  if (action === 'comment') {
    const listingId = params.listing_id ? String(params.listing_id) : '';
    const authorRaw = params.author ? String(params.author) : '';
    const contentRaw = params.content ? String(params.content) : '';
    if (!listingId || !authorRaw || !contentRaw) return json({ error: 'Required: listing_id, author, content' }, 400);
    if (!UUID_RE.test(listingId)) return json({ error: "Invalid 'listing_id': must be a UUID" }, 400);
    const exists = await env.DB.prepare('SELECT 1 FROM listings WHERE id = ?').bind(listingId).first();
    if (!exists) return json({ error: `Listing not found: ${listingId}` }, 404);
    const id = uuid();
    await env.DB.prepare('INSERT INTO comments (id, listing_id, user_id, author, content, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(id, listingId, CURATOR_USER_ID, authorRaw.slice(0, COMMENT_AUTHOR_CAP), contentRaw.slice(0, COMMENT_CONTENT_CAP), nowIso())
      .run();
    return json({ id });
  }

  // ---------- UPLOAD ----------
  if (action === 'upload') {
    const ct = request.headers.get('content-type') || '';
    let bytes: Uint8Array;
    let mime = '';
    if (ct.includes('multipart/form-data')) {
      const len = Number(request.headers.get('content-length') || 0);
      if (len > MAX_UPLOAD + 64 * 1024) return json({ error: `File too large (${len} bytes). Max ${MAX_UPLOAD}.` }, 413);
      const form = await request.formData();
      const file = form.get('file') as unknown;
      if (!file || typeof file !== 'object' || !('arrayBuffer' in file)) {
        return json({ error: "Missing 'file' field in multipart body" }, 400);
      }
      mime = (file as File).type || '';
      bytes = new Uint8Array(await (file as File).arrayBuffer());
    } else {
      const b64 = typeof params.content_base64 === 'string' ? params.content_base64 : '';
      mime = typeof params.content_type === 'string' ? params.content_type : '';
      if (!b64 || !mime) {
        return json({ error: 'Provide multipart \'file\' OR JSON { filename, content_base64, content_type }' }, 400);
      }
      try {
        bytes = decodeBase64(b64);
      } catch {
        return json({ error: 'Invalid base64 content' }, 400);
      }
    }
    if (!UPLOAD_MIME[mime]) {
      return json({ error: `Unsupported content_type '${mime}'. Allowed: ${Object.keys(UPLOAD_MIME).join(', ')}` }, 400);
    }
    if (!bytes.byteLength) return json({ error: 'Empty file' }, 400);
    if (bytes.byteLength > MAX_UPLOAD) {
      return json({ error: `File too large (${bytes.byteLength} bytes). Max ${MAX_UPLOAD}.` }, 413);
    }
    const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    const url = await storeUpload(env, origin, CURATOR_USER_ID, mime, buf, null);
    if (url === 'full' || url === 'quota') return json({ error: 'Image storage is full' }, 507);
    return json({ url });
  }

  return json({
    error: 'Unknown action',
    hint: 'Use /sudo-api/like, /sudo-api/listing (POST/DELETE), /sudo-api/listing-update, /sudo-api/admin-update, /sudo-api/comment, or /sudo-api/upload',
  }, 404);
}

export const onRequest: PagesFunction<Env, 'path'> = async ({ request, env, params: route }) => {
  if (request.method === 'OPTIONS') return new Response(null, { headers: CORS });
  try {
    const segs = ([] as string[]).concat((route.path as string[] | string | undefined) ?? []).filter(Boolean);
    const action = segs.length ? segs[segs.length - 1] : 'sudo-api';
    const key = request.headers.get('x-sudo-key');
    // Hash both sides so the comparison time does not depend on the key length.
    const authed = !!env.SUDO_API_KEY && !!key && safeEqual(await sha256(key), await sha256(env.SUDO_API_KEY));
    if (!authed) {
      if (await rateLimited(env, `sudo-fail:${await clientKey(request, env)}`, 30, 3600_000)) {
        return json({ error: 'Too many failed attempts' }, 429);
      }
      if (action === 'comment' && request.method === 'DELETE') return json({ error: 'Unauthorized' }, 401);
      if (action === 'like') return json({ error: 'Forbidden: invalid or missing key' }, 403);
      return json({ error: 'Forbidden: missing or invalid x-sudo-key header' }, 403);
    }
    const allowed = ALLOWED_METHODS[action];
    if (allowed && !allowed.includes(request.method)) {
      return json({ error: 'method not allowed', path: new URL(request.url).pathname, allowed }, 405);
    }
    const params = await readParams(request);
    return await handle(request, env, action, params);
  } catch (e) {
    if (e instanceof HttpError) return json(e.body, e.status);
    console.log(`sudo-api error: ${(e as Error).message}`);
    return json({ error: (e as Error).message || 'Unknown error' }, 500);
  }
};
