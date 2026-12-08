/**
 * /api/upload — image upload for pasted screenshots in comments and posts (replaces the Supabase
 * `user-uploads` bucket for NEW files; old files are static under /media/user-uploads/).
 *   POST multipart/form-data {file}  signed in. image/jpeg|png|webp|gif, max 1.5 MB (the browser downscales first).
 *   201 {url}  -> absolute URL served by functions/uploads/[name].ts from the D1 `uploads` table.
 */
import { type Env, err, getUser, json, nowIso, rateLimited, uuid } from '../../server/lib';

const MAX_UPLOAD = 1.5 * 1024 * 1024;
const TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' };

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  try {
    const u = await getUser(request, env);
    if (!u) return err(401, 'Sign in first');
    const len = Number(request.headers.get('content-length') || 0);
    if (len > MAX_UPLOAD + 64 * 1024) return err(413, 'File too large (max 1.5 MB)');
    let file: File | null = null;
    try {
      const form = await request.formData();
      const f = form.get('file') as unknown;
      file = f && typeof f === 'object' && 'arrayBuffer' in f ? (f as File) : null;
    } catch {
      return err(400, 'Expected multipart/form-data with a file field');
    }
    if (!file) return err(400, 'file is required');
    const ext = TYPES[file.type];
    if (!ext) return err(415, 'Only JPEG, PNG, WebP or GIF images');
    if (file.size > MAX_UPLOAD) return err(413, 'File too large (max 1.5 MB)');
    if (await rateLimited(env, `upload:${u.id}`, 30, 3600_000)) return err(429, 'Too many uploads, try later');
    const id = uuid();
    const bytes = await file.arrayBuffer();
    await env.DB.prepare('INSERT INTO uploads (id, user_id, content_type, size, bytes, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(id, u.id, file.type, bytes.byteLength, bytes, nowIso())
      .run();
    return json({ url: `${new URL(request.url).origin}/uploads/${id}.${ext}` }, 201);
  } catch (e) {
    console.log(`upload failed: ${(e as Error).message}`);
    return err(500, 'Server error');
  }
};
