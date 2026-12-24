/**
 * /api/upload — image upload for pasted screenshots in comments and posts (replaces the Supabase
 * `user-uploads` bucket for NEW files; old files are static under /media/user-uploads/).
 *   POST multipart/form-data {file}  signed in. image/jpeg|png|webp|gif, max 1.5 MB (the browser downscales first).
 *   201 {url}  -> absolute URL served by functions/uploads/[name].ts from the D1 `uploads` table.
 *   413 too large or the user's 10 MB quota is used up, 415 wrong type, 429 too many, 507 storage full.
 */
import {
  type Env, MAX_UPLOAD, UPLOAD_TYPES, USER_UPLOAD_QUOTA, err, getUser, json, rateLimited, storeUpload,
} from '../../server/lib';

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
    if (!UPLOAD_TYPES[file.type]) return err(415, 'Only JPEG, PNG, WebP or GIF images');
    if (file.size > MAX_UPLOAD) return err(413, 'File too large (max 1.5 MB)');
    if (file.size === 0) return err(400, 'Empty file');
    if (await rateLimited(env, `upload:${u.id}`, 30, 3600_000)) return err(429, 'Too many uploads, try later');
    const bytes = await file.arrayBuffer();
    const url = await storeUpload(env, new URL(request.url).origin, u.id, file.type, bytes, u.isAdmin ? null : USER_UPLOAD_QUOTA);
    if (url === 'quota') return err(413, 'Upload quota reached (10 MB per account)');
    if (url === 'full') return err(507, 'Image storage is full, please tell the site admin');
    return json({ url }, 201);
  } catch (e) {
    console.log(`upload failed: ${(e as Error).message}`);
    return err(500, 'Server error');
  }
};
