/**
 * /api/comments
 *   GET ?listing_id=<uuid>[&order=desc&limit=10]  public. Comment rows (oldest first by default).
 *   POST {listing_id, content, author?}            signed in. 201 {comment}
 *     Non-admins: author comes from the profile (old Postgres trigger). Admins may set a custom author.
 *   DELETE ?id=<uuid>                              admin only.
 */
import { type Env, UUID_RE, displayName, err, getUser, json, nowIso, rateLimited, readJson, uuid } from '../../server/lib';

const MAX_CONTENT = 5000;

export const onRequest: PagesFunction<Env> = async ({ request, env }) => {
  try {
    const url = new URL(request.url);
    if (request.method === 'GET') {
      const listingId = url.searchParams.get('listing_id') || '';
      if (!UUID_RE.test(listingId)) return err(422, 'listing_id is required');
      const desc = url.searchParams.get('order') === 'desc';
      const limit = Math.min(Math.max(Number(url.searchParams.get('limit')) || 1000, 1), 1000);
      const { results } = await env.DB.prepare(
        `SELECT id, listing_id, user_id, author, content, created_at FROM comments WHERE listing_id = ?
         ORDER BY created_at ${desc ? 'DESC' : 'ASC'} LIMIT ?`,
      )
        .bind(listingId, limit)
        .all();
      return json(results);
    }
    if (request.method === 'POST') {
      const u = await getUser(request, env);
      if (!u) return err(401, 'Sign in to comment');
      const body = await readJson<{ listing_id?: unknown; content?: unknown; author?: unknown }>(request);
      const listingId = typeof body?.listing_id === 'string' ? body.listing_id : '';
      const content = typeof body?.content === 'string' ? body.content.trim() : '';
      if (!UUID_RE.test(listingId)) return err(422, 'listing_id is required');
      if (!content || content.length > MAX_CONTENT) return err(422, `content must be 1-${MAX_CONTENT} characters`);
      const exists = await env.DB.prepare('SELECT status, user_id FROM listings WHERE id = ?')
        .bind(listingId)
        .first<{ status: string; user_id: string | null }>();
      // Hidden (pending or rejected) listings take reactions only from their owner or an admin.
      if (!exists || (exists.status !== 'approved' && !u.isAdmin && exists.user_id !== u.id)) return err(404, 'Listing not found');
      if (!u.isAdmin && (await rateLimited(env, `comment:${u.id}`, 30, 3600_000))) return err(429, 'Too many comments, try later');
      const custom = typeof body?.author === 'string' ? body.author.trim().slice(0, 100) : '';
      const author = u.isAdmin && custom ? custom : displayName(u);
      const row = { id: uuid(), listing_id: listingId, user_id: u.id, author, content, created_at: nowIso() };
      await env.DB.prepare(
        'INSERT INTO comments (id, listing_id, user_id, author, content, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      )
        .bind(row.id, row.listing_id, row.user_id, row.author, row.content, row.created_at)
        .run();
      return json({ comment: row }, 201);
    }
    if (request.method === 'DELETE') {
      const u = await getUser(request, env);
      if (!u?.isAdmin) return err(403, 'Admin access required');
      const id = url.searchParams.get('id') || '';
      if (!UUID_RE.test(id)) return err(422, 'id is required');
      const res = await env.DB.batch([
        env.DB.prepare('DELETE FROM comment_likes WHERE comment_id = ?').bind(id),
        env.DB.prepare('DELETE FROM comments WHERE id = ?').bind(id),
      ]);
      return res[1].meta.changes ? json({ ok: true, id }) : err(404, 'Comment not found');
    }
    return err(405, 'Method not allowed');
  } catch (e) {
    console.log(`comments failed: ${(e as Error).message}`);
    return err(500, 'Server error');
  }
};
