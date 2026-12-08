/**
 * /api/counts — engagement totals for the listing cards (replaces three Supabase selects).
 *   GET -> {thumbs: {listing_id: n}, comments: {listing_id: n}, mine: [listing_id...]}
 * `mine` lists the listings the signed-in user has thumbed (empty when signed out).
 * Only counts leave the server; user ids of thumbs stay private (as the old RLS intended).
 */
import { type Env, err, getUser, json } from '../../server/lib';

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  try {
    const u = await getUser(request, env);
    const [t, c, m] = await env.DB.batch([
      env.DB.prepare('SELECT listing_id, COUNT(*) AS n FROM listing_thumbs GROUP BY listing_id'),
      env.DB.prepare('SELECT listing_id, COUNT(*) AS n FROM comments GROUP BY listing_id'),
      env.DB.prepare('SELECT DISTINCT listing_id FROM listing_thumbs WHERE user_id = ?').bind(u?.id ?? ''),
    ]);
    const toMap = (rows: unknown[]) =>
      Object.fromEntries((rows as { listing_id: string; n: number }[]).map((r) => [r.listing_id, r.n]));
    return json({
      thumbs: toMap(t.results),
      comments: toMap(c.results),
      mine: (m.results as { listing_id: string }[]).map((r) => r.listing_id),
    });
  } catch (e) {
    console.log(`counts failed: ${(e as Error).message}`);
    return err(500, 'Server error');
  }
};
