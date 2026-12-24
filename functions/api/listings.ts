/**
 * /api/listings — replaces the Supabase `listings` table calls.
 *
 *   GET                       approved listings, every column (same row shape PostgREST returned)
 *   GET ?latest=10            newest N approved listings (signage pages /tv, /tvmulti)
 *   GET ?category=events      approved listings of one category (also used by prospera.events and
 *                             bitcoinroatan.info, which read .Place events). Add &from=YYYY-MM-DD to keep
 *                             events dated on/after that day or undated.
 *   GET ?id=<uuid>            one approved listing -> {listing} | 404
 *   GET ?select=sitemap       [{id, updated_at}] for scripts/generate-sitemap.ts
 *   GET ?all=1                admin only: every listing, newest first (/admin)
 *   POST {fields}             signed in: create. Non-admins may set status pending|approved only; author_name
 *                             comes from the profile (old Postgres trigger). 201 {id, created_at}
 *   GET with any of q, tag, updated_since, created_since, limit, offset, order, fields, status:
 *                             filtered read for scripts (see README "Listings API"). Plain array plus x-total-count.
 *                             status=pending|rejected|all needs the x-sudo-key header.
 *   PATCH {id, ...fields}     admin: any listing. Owner: within 60 minutes of creating it, not after a moderator
 *                             rejected it, and never self-approving a pending listing. 200 {listing}
 *   DELETE ?id=<uuid>         admin only. Removes its comments, comment likes and thumbs too.
 * Public GETs send CORS * so other sites can read events.
 */
import {
  type Ctx, type Env, CATEGORIES, LISTING_FIELDS, STATUSES, UUID_RE, cleanListing, displayName, err, getUser,
  insertRow, json, listingOut, nowIso, rateLimited, readJson, safeEqual, sha256, updateStmt, uuid,
} from '../../server/lib';

const CORS = { 'access-control-allow-origin': '*' };
const EDIT_WINDOW_MS = 60 * 60_000;

// Extra read filters for scripts (Agora, other sites). Only used when one of these params is present, so the
// page's own requests keep their exact old behaviour.
const FILTER_PARAMS = ['q', 'tag', 'updated_since', 'created_since', 'limit', 'offset', 'order', 'fields', 'status'];
const ORDERS: Record<string, string> = {
  'created_at.desc': 'created_at DESC',
  'created_at.asc': 'created_at ASC',
  'updated_at.desc': 'updated_at DESC',
  'updated_at.asc': 'updated_at ASC',
  'event_date.asc': 'event_date IS NULL, event_date, created_at',
};
const COLUMNS = new Set([
  'id', 'user_id', 'status', 'created_at', 'updated_at', ...Object.keys(LISTING_FIELDS),
]);

async function hasSudoKey(request: Request, env: Env): Promise<boolean> {
  const k = request.headers.get('x-sudo-key') || '';
  return !!env.SUDO_API_KEY && !!k && safeEqual(await sha256(k), await sha256(env.SUDO_API_KEY));
}

const bad = (status: number, error: string) => json({ error }, status, CORS);

async function filtered(request: Request, env: Env, q: URLSearchParams) {
  const where: string[] = [];
  const binds: unknown[] = [];
  const status = q.get('status') || 'approved';
  if (status !== 'approved') {
    if (!(await hasSudoKey(request, env))) return bad(403, 'status other than approved needs the x-sudo-key header');
    if (status !== 'all' && !STATUSES.has(status)) return bad(400, 'status must be approved, pending, rejected or all');
  }
  if (status !== 'all') {
    where.push('status = ?');
    binds.push(status);
  }
  const category = q.get('category');
  if (category) {
    if (!CATEGORIES.has(category)) return bad(400, 'invalid category');
    where.push('category = ?');
    binds.push(category);
  }
  const from = q.get('from');
  if (from) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from)) return bad(400, 'from must be YYYY-MM-DD');
    where.push('(event_date IS NULL OR event_date >= ?)');
    binds.push(from);
  }
  for (const [param, col] of [['updated_since', 'updated_at'], ['created_since', 'created_at']]) {
    const v = q.get(param);
    if (!v) continue;
    const t = Date.parse(v);
    if (!Number.isFinite(t)) return bad(400, `${param} must be an ISO 8601 date or timestamp`);
    where.push(`${col} >= ?`);
    binds.push(new Date(t).toISOString());
  }
  const tag = q.get('tag');
  if (tag) {
    where.push('EXISTS (SELECT 1 FROM json_each(listings.tags) WHERE json_each.value = ?)');
    binds.push(tag);
  }
  const text = q.get('q');
  if (text) {
    // Same columns the old PostgREST `or=(...ilike...)` filters used; tags match exactly.
    const like = `%${text.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    where.push(
      "(name LIKE ? ESCAPE '\\' OR short_description LIKE ? ESCAPE '\\' OR long_description LIKE ? ESCAPE '\\' OR event_host LIKE ? ESCAPE '\\' OR EXISTS (SELECT 1 FROM json_each(listings.tags) WHERE json_each.value = ?))",
    );
    binds.push(like, like, like, like, text);
  }
  const order = q.get('order') || (category && from ? 'event_date.asc' : 'created_at.desc');
  if (!ORDERS[order]) return bad(400, `order must be one of ${Object.keys(ORDERS).join(', ')}`);
  let cols = '*';
  const fields = q.get('fields');
  if (fields) {
    const list = fields.split(',').map((f) => f.trim()).filter(Boolean);
    const unknown = list.filter((f) => !COLUMNS.has(f));
    if (!list.length || unknown.length) return bad(400, `unknown fields: ${unknown.join(', ') || '(none given)'}`);
    cols = list.join(', ');
  }
  const limitRaw = q.get('limit');
  const limit = limitRaw ? Math.floor(Number(limitRaw)) : 1000;
  const offset = Math.floor(Number(q.get('offset') || 0));
  if (!(limit >= 1 && limit <= 1000)) return bad(400, 'limit must be 1-1000');
  if (!(offset >= 0)) return bad(400, 'offset must be 0 or more');

  const w = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const [total, page] = await env.DB.batch([
    env.DB.prepare(`SELECT COUNT(*) AS n FROM listings ${w}`).bind(...binds),
    env.DB.prepare(`SELECT ${cols} FROM listings ${w} ORDER BY ${ORDERS[order]} LIMIT ? OFFSET ?`).bind(...binds, limit, offset),
  ]);
  const rows = (page.results as Record<string, unknown>[]).map((r) => {
    const o = listingOut(r);
    for (const k of Object.keys(o)) if (!(k in r)) delete o[k]; // listingOut adds booleans/tags; keep only asked fields
    return o;
  });
  const count = (total.results[0] as { n: number }).n;
  return json(rows, 200, { ...CORS, 'x-total-count': String(count), 'access-control-expose-headers': 'x-total-count' });
}

async function list(ctx: Ctx) {
  const { request, env } = ctx;
  const q = new URL(request.url).searchParams;
  if (!q.get('all') && !q.get('id') && !q.get('select') && !q.get('latest') && FILTER_PARAMS.some((p) => q.has(p))) {
    return filtered(request, env, q);
  }
  if (q.get('all')) {
    const u = await getUser(request, env);
    if (!u?.isAdmin) return err(403, 'Admin access required');
    const { results } = await env.DB.prepare('SELECT * FROM listings ORDER BY created_at DESC').all();
    return json(results.map(listingOut));
  }
  if (q.get('select') === 'sitemap') {
    const { results } = await env.DB.prepare(
      "SELECT id, updated_at FROM listings WHERE status = 'approved' ORDER BY created_at",
    ).all();
    return json(results, 200, CORS);
  }
  const id = q.get('id');
  if (id) {
    if (!UUID_RE.test(id)) return err(404, 'Listing not found');
    const row = await env.DB.prepare("SELECT * FROM listings WHERE id = ? AND status = 'approved'").bind(id).first();
    return row ? json({ listing: listingOut(row) }, 200, CORS) : json({ error: 'Listing not found' }, 404, CORS);
  }
  const latest = Number(q.get('latest'));
  if (latest) {
    const { results } = await env.DB.prepare(
      "SELECT * FROM listings WHERE status = 'approved' ORDER BY created_at DESC LIMIT ?",
    )
      .bind(Math.min(Math.max(1, Math.floor(latest)), 100))
      .all();
    return json(results.map(listingOut), 200, CORS);
  }
  const category = q.get('category');
  if (category) {
    const from = q.get('from');
    const dated = from && /^\d{4}-\d{2}-\d{2}$/.test(from);
    const stmt = dated
      ? env.DB.prepare(
          "SELECT * FROM listings WHERE status = 'approved' AND category = ? AND (event_date IS NULL OR event_date >= ?) ORDER BY event_date IS NULL, event_date, created_at",
        ).bind(category, from)
      : env.DB.prepare("SELECT * FROM listings WHERE status = 'approved' AND category = ? ORDER BY created_at DESC").bind(category);
    const { results } = await stmt.all();
    return json(results.map(listingOut), 200, CORS);
  }
  const { results } = await env.DB.prepare("SELECT * FROM listings WHERE status = 'approved'").all();
  return json(results.map(listingOut), 200, CORS);
}

async function create(ctx: Ctx) {
  const { request, env } = ctx;
  const u = await getUser(request, env);
  if (!u) return err(401, 'Sign in to post');
  if (!u.isAdmin && (await rateLimited(env, `post:${u.id}`, 20, 3600_000))) return err(429, 'Too many posts, try again later');
  const body = await readJson(request);
  if (!body) return err(400, 'Invalid JSON');
  const [fields, problem] = cleanListing(body);
  if (problem) return err(422, problem);
  for (const k of ['name', 'short_description', 'category']) if (!fields[k]) return err(422, `${k} is required`);
  if (!u.isAdmin) {
    if (fields.status && fields.status !== 'pending' && fields.status !== 'approved') return err(422, 'invalid status');
    delete fields.is_featured;
    delete fields.is_special;
    fields.author_name = displayName(u);
  }
  const t = nowIso();
  const row = { id: uuid(), status: 'pending', ...fields, user_id: u.id, created_at: t, updated_at: t };
  await insertRow(env, 'listings', row);
  return json({ id: row.id, created_at: t }, 201);
}

async function update(ctx: Ctx) {
  const { request, env } = ctx;
  const u = await getUser(request, env);
  if (!u) return err(401, 'Sign in first');
  const body = await readJson<Record<string, unknown>>(request);
  const id = typeof body?.id === 'string' ? body.id : '';
  if (!UUID_RE.test(id)) return err(422, 'id is required');
  const cur = await env.DB.prepare('SELECT user_id, created_at, status FROM listings WHERE id = ?')
    .bind(id)
    .first<{ user_id: string | null; created_at: string; status: string }>();
  if (!cur) return err(404, 'Listing not found');
  if (!u.isAdmin) {
    const fresh = Date.now() - Date.parse(cur.created_at) < EDIT_WINDOW_MS;
    if (cur.user_id !== u.id || !fresh) return err(403, 'Edit window closed');
    if (cur.status === 'rejected') return err(403, 'This listing was removed by a moderator');
  }
  const [fields, problem] = cleanListing(body!);
  if (problem) return err(422, problem);
  if (!u.isAdmin) {
    if (fields.status && fields.status !== 'pending' && fields.status !== 'approved') return err(422, 'invalid status');
    // Owners may withdraw their listing to pending, never approve a pending one themselves.
    if (fields.status !== 'pending' || cur.status === 'pending') delete fields.status;
    delete fields.is_featured;
    delete fields.is_special;
    fields.author_name = displayName(u);
  }
  fields.updated_at = nowIso();
  await updateStmt(env, 'listings', id, fields).run();
  const row = await env.DB.prepare('SELECT * FROM listings WHERE id = ?').bind(id).first();
  return json({ listing: listingOut(row!) });
}

async function remove(ctx: Ctx) {
  const { request, env } = ctx;
  const u = await getUser(request, env);
  if (!u?.isAdmin) return err(403, 'Admin access required');
  const id = new URL(request.url).searchParams.get('id') || '';
  if (!UUID_RE.test(id)) return err(422, 'id is required');
  const res = await env.DB.batch([
    env.DB.prepare('DELETE FROM comment_likes WHERE comment_id IN (SELECT id FROM comments WHERE listing_id = ?)').bind(id),
    env.DB.prepare('DELETE FROM comments WHERE listing_id = ?').bind(id),
    env.DB.prepare('DELETE FROM listing_thumbs WHERE listing_id = ?').bind(id),
    env.DB.prepare('DELETE FROM listings WHERE id = ?').bind(id),
  ]);
  const deleted = res[3].meta.changes;
  return deleted ? json({ ok: true, id }) : err(404, 'Listing not found');
}

export const onRequest: PagesFunction<Env> = async (ctx) => {
  const c = ctx as unknown as Ctx;
  try {
    switch (ctx.request.method) {
      case 'GET':
        return await list(c);
      case 'POST':
        return await create(c);
      case 'PATCH':
        return await update(c);
      case 'DELETE':
        return await remove(c);
      case 'OPTIONS':
        return new Response(null, {
          headers: { ...CORS, 'access-control-allow-methods': 'GET', 'access-control-allow-headers': 'x-sudo-key, content-type' },
        });
      default:
        return err(405, 'Method not allowed');
    }
  } catch (e) {
    console.log(`listings ${ctx.request.method} failed: ${(e as Error).message}`);
    return err(500, 'Server error');
  }
};
