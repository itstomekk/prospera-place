/** GET /uploads/<id>.<ext> — serve an image stored in the D1 `uploads` table by /api/upload. */
import type { Env } from '../../server/lib';

export const onRequestGet: PagesFunction<Env, 'name'> = async ({ params, env }) => {
  const m = /^([0-9a-f-]{36})\.(jpg|png|webp|gif)$/i.exec(String(params.name));
  if (!m) return new Response('Not found', { status: 404 });
  const row = await env.DB.prepare('SELECT content_type, bytes FROM uploads WHERE id = ?')
    .bind(m[1].toLowerCase())
    .first<{ content_type: string; bytes: ArrayBuffer | number[] }>();
  if (!row) return new Response('Not found', { status: 404 });
  const body = row.bytes instanceof ArrayBuffer ? row.bytes : new Uint8Array(row.bytes);
  return new Response(body, {
    headers: {
      'content-type': row.content_type,
      'cache-control': 'public, max-age=31536000, immutable',
      'x-content-type-options': 'nosniff',
      // Opened directly, an upload gets no script, plugin or same-origin rights.
      'content-security-policy': "default-src 'none'; img-src 'self'; sandbox",
    },
  });
};
