/**
 * /api/thumbs — toggle a thumbs-up on a listing.
 *   POST {listing_id, multiple?} signed in. 200 {added: true|false}
 * `multiple: true` stacks another thumb instead of toggling; only admins may do that
 * (the old site allowed it to anyone who knew the public ?sudo= URL key).
 */
import { type Env, UUID_RE, err, getUser, json, nowIso, rateLimited, readJson, uuid } from '../../server/lib';

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  try {
    const u = await getUser(request, env);
    if (!u) return err(401, 'Sign in first');
    const body = await readJson<{ listing_id?: unknown; multiple?: unknown }>(request);
    const listingId = typeof body?.listing_id === 'string' ? body.listing_id : '';
    if (!UUID_RE.test(listingId)) return err(422, 'listing_id is required');
    const exists = await env.DB.prepare('SELECT status, user_id FROM listings WHERE id = ?')
      .bind(listingId)
      .first<{ status: string; user_id: string | null }>();
    // Hidden (pending or rejected) listings take reactions only from their owner or an admin.
    if (!exists || (exists.status !== 'approved' && !u.isAdmin && exists.user_id !== u.id)) return err(404, 'Listing not found');
    if (await rateLimited(env, `thumb:${u.id}`, 120, 3600_000)) return err(429, 'Slow down');

    if (body?.multiple === true && u.isAdmin) {
      await env.DB.prepare('INSERT INTO listing_thumbs (id, listing_id, user_id, created_at) VALUES (?, ?, ?, ?)')
        .bind(uuid(), listingId, u.id, nowIso())
        .run();
      return json({ added: true });
    }
    const del = await env.DB.prepare('DELETE FROM listing_thumbs WHERE listing_id = ? AND user_id = ?')
      .bind(listingId, u.id)
      .run();
    if (del.meta.changes > 0) return json({ added: false });
    await env.DB.prepare('INSERT INTO listing_thumbs (id, listing_id, user_id, created_at) VALUES (?, ?, ?, ?)')
      .bind(uuid(), listingId, u.id, nowIso())
      .run();
    return json({ added: true });
  } catch (e) {
    console.log(`thumbs failed: ${(e as Error).message}`);
    return err(500, 'Server error');
  }
};
