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
 *   PATCH {id, ...fields}     admin: any listing. Owner: within 60 minutes of creating it. 200 {listing}
 *   DELETE ?id=<uuid>         admin only. Removes its comments, comment likes and thumbs too.
 * Public GETs send CORS * so other sites can read events.
 */
import {
  type Ctx, type Env, UUID_RE, cleanListing, displayName, err, getUser, insertRow, json, listingOut,
  nowIso, rateLimited, readJson, updateStmt, uuid,
} from '../../server/lib';

const CORS = { 'access-control-allow-origin': '*' };
const EDIT_WINDOW_MS = 60 * 60_000;

async function list(ctx: Ctx) {
  const { request, env } = ctx;
  const q = new URL(request.url).searchParams;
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
  const cur = await env.DB.prepare('SELECT user_id, created_at FROM listings WHERE id = ?')
    .bind(id)
    .first<{ user_id: string | null; created_at: string }>();
  if (!cur) return err(404, 'Listing not found');
  if (!u.isAdmin) {
    const fresh = Date.now() - Date.parse(cur.created_at) < EDIT_WINDOW_MS;
    if (cur.user_id !== u.id || !fresh) return err(403, 'Edit window closed');
  }
  const [fields, problem] = cleanListing(body!);
  if (problem) return err(422, problem);
  if (!u.isAdmin) {
    if (fields.status && fields.status !== 'pending' && fields.status !== 'approved') return err(422, 'invalid status');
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
        return new Response(null, { headers: { ...CORS, 'access-control-allow-methods': 'GET' } });
      default:
        return err(405, 'Method not allowed');
    }
  } catch (e) {
    console.log(`listings ${ctx.request.method} failed: ${(e as Error).message}`);
    return err(500, 'Server error');
  }
};
