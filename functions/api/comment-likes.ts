/**
 * /api/comment-likes
 *   GET ?listing_id=<uuid>   public. {counts: {comment_id: n}, mine: [comment_id...]}
 *   POST {comment_id}         signed in. Toggle. 200 {added: true|false}
 */
import { type Env, UUID_RE, err, getUser, json, nowIso, rateLimited, readJson, uuid } from '../../server/lib';

export const onRequest: PagesFunction<Env> = async ({ request, env }) => {
  try {
    if (request.method === 'GET') {
      const listingId = new URL(request.url).searchParams.get('listing_id') || '';
      if (!UUID_RE.test(listingId)) return err(422, 'listing_id is required');
      const u = await getUser(request, env);
      const { results } = await env.DB.prepare(
        `SELECT l.comment_id, COUNT(*) AS n, MAX(l.user_id = ?) AS mine
         FROM comment_likes l JOIN comments c ON c.id = l.comment_id
         WHERE c.listing_id = ? GROUP BY l.comment_id`,
      )
        .bind(u?.id ?? '', listingId)
        .all<{ comment_id: string; n: number; mine: number }>();
      return json({
        counts: Object.fromEntries(results.map((r) => [r.comment_id, r.n])),
        mine: results.filter((r) => r.mine).map((r) => r.comment_id),
      });
    }
    if (request.method === 'POST') {
      const u = await getUser(request, env);
      if (!u) return err(401, 'Sign in first');
      const body = await readJson<{ comment_id?: unknown }>(request);
      const commentId = typeof body?.comment_id === 'string' ? body.comment_id : '';
      if (!UUID_RE.test(commentId)) return err(422, 'comment_id is required');
      const exists = await env.DB.prepare('SELECT 1 FROM comments WHERE id = ?').bind(commentId).first();
      if (!exists) return err(404, 'Comment not found');
      if (await rateLimited(env, `clike:${u.id}`, 120, 3600_000)) return err(429, 'Slow down');
      const del = await env.DB.prepare('DELETE FROM comment_likes WHERE comment_id = ? AND user_id = ?')
        .bind(commentId, u.id)
        .run();
      if (del.meta.changes > 0) return json({ added: false });
      await env.DB.prepare('INSERT INTO comment_likes (id, comment_id, user_id, created_at) VALUES (?, ?, ?, ?)')
        .bind(uuid(), commentId, u.id, nowIso())
        .run();
      return json({ added: true });
    }
    return err(405, 'Method not allowed');
  } catch (e) {
    console.log(`comment-likes failed: ${(e as Error).message}`);
    return err(500, 'Server error');
  }
};
