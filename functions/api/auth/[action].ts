/**
 * /api/auth/* — email login that replaces Supabase Auth.
 *
 *   POST /api/auth/request {email}        store the email (captured_emails), create a one-time link + 6-digit
 *                                         code, email both via Resend. 200 {ok, emailSent}. 422 bad email, 429.
 *   POST /api/auth/verify  {email, code}  check the code, set the session cookie. 200 {user} | 400 | 429.
 *   GET  /api/auth/callback?token=...     magic link target: set the cookie, redirect to /.
 *                                         Bad/expired link -> /#error_code=otp_expired (the banner explains it).
 *   GET  /api/auth/me                     {user: {id,email} | null, profile, isAdmin}
 *   POST /api/auth/logout                 clear the cookie.
 *   POST /api/auth/admin {password}       ADMIN_PASSWORD login: session for the admin account (user_roles).
 *   POST /api/auth/profile {username}     update the signed-in user's username.
 *
 * Users migrated from Supabase keep their old id: login looks the profile up by email.
 */
import {
  type Ctx, type Env, EMAIL_RE, clearSessionCookie, clientKey, err, getUser, json, nowIso, randomHex,
  rateLimited, readJson, safeEqual, sessionCookie, sha256, uuid,
} from '../../../server/lib';
import { loginEmail, sendEmail } from '../../../server/email';

const TOKEN_TTL_MS = 3600_000;
const MAX_CODE_ATTEMPTS = 5;

async function profileForEmail(env: Env, email: string): Promise<string> {
  const found = await env.DB.prepare('SELECT id FROM profiles WHERE email = ?').bind(email).first<{ id: string }>();
  if (found) return found.id;
  const id = uuid();
  const t = nowIso();
  await env.DB.prepare(
    'INSERT INTO profiles (id, username, email, created_at, updated_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(email) DO NOTHING',
  )
    .bind(id, email.split('@')[0], email, t, t)
    .run();
  const again = await env.DB.prepare('SELECT id FROM profiles WHERE email = ?').bind(email).first<{ id: string }>();
  return again!.id;
}

async function me(ctx: Ctx) {
  const u = await getUser(ctx.request, ctx.env);
  if (!u) return json({ user: null, profile: null, isAdmin: false });
  return json({
    user: { id: u.id, email: u.email },
    profile: { id: u.id, email: u.email, username: u.username },
    isAdmin: u.isAdmin,
  });
}

async function request(ctx: Ctx) {
  const { request: req, env } = ctx;
  const body = await readJson<{ email?: unknown }>(req);
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!email || email.length > 254 || !EMAIL_RE.test(email)) return err(422, 'Please enter a valid email address');
  if (await rateLimited(env, `auth-ip:${await clientKey(req, env)}`, 10, 3600_000)) {
    return err(429, 'Too many sign-in requests. Try again later.');
  }
  if (await rateLimited(env, `auth-email:${await sha256(email)}`, 5, 3600_000)) {
    return err(429, 'Too many sign-in emails for this address. Try again later.');
  }
  await env.DB.prepare('INSERT INTO captured_emails (id, email, created_at) VALUES (?, ?, ?) ON CONFLICT(email) DO NOTHING')
    .bind(uuid(), email, nowIso())
    .run();

  const token = randomHex(32);
  const code = String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000));
  const now = Date.now();
  await env.DB.prepare(
    'INSERT INTO auth_tokens (token_hash, email, code_hash, attempts, expires_at, created_at) VALUES (?, ?, ?, 0, ?, ?)',
  )
    .bind(await sha256(token), email, await sha256(`${email}:${code}`), now + TOKEN_TTL_MS, now)
    .run();
  // Housekeeping: drop expired tokens.
  await env.DB.prepare('DELETE FROM auth_tokens WHERE expires_at < ?').bind(now - 86400_000).run();

  const link = `${new URL(req.url).origin}/api/auth/callback?token=${token}`;
  const m = loginEmail(link, code);
  const emailSent = await sendEmail(env, email, m.subject, m.text, m.html);
  return json({ ok: true, emailSent });
}

async function verify(ctx: Ctx) {
  const { request: req, env } = ctx;
  if (!env.SESSION_SECRET) return err(500, 'Server configuration error');
  const body = await readJson<{ email?: unknown; code?: unknown }>(req);
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  const code = typeof body?.code === 'string' ? body.code.trim() : '';
  if (!EMAIL_RE.test(email) || !/^\d{6}$/.test(code)) return err(400, 'Invalid or expired code');
  if (await rateLimited(env, `verify-ip:${await clientKey(req, env)}`, 20, 3600_000)) return err(429, 'Too many attempts');
  const row = await env.DB.prepare(
    'SELECT token_hash, code_hash, attempts FROM auth_tokens WHERE email = ? AND used_at IS NULL AND expires_at > ? ORDER BY created_at DESC LIMIT 1',
  )
    .bind(email, Date.now())
    .first<{ token_hash: string; code_hash: string; attempts: number }>();
  if (!row || row.attempts >= MAX_CODE_ATTEMPTS) return err(400, 'Invalid or expired code');
  if (!safeEqual(row.code_hash, await sha256(`${email}:${code}`))) {
    await env.DB.prepare('UPDATE auth_tokens SET attempts = attempts + 1 WHERE token_hash = ?').bind(row.token_hash).run();
    return err(400, 'Invalid or expired code');
  }
  await env.DB.prepare('UPDATE auth_tokens SET used_at = ? WHERE token_hash = ?').bind(Date.now(), row.token_hash).run();
  const uid = await profileForEmail(env, email);
  return json({ user: { id: uid, email } }, 200, { 'set-cookie': await sessionCookie(env, uid, req) });
}

async function callback(ctx: Ctx) {
  const { request: req, env } = ctx;
  const url = new URL(req.url);
  const fail = Response.redirect(`${url.origin}/#error_code=otp_expired`, 302);
  const token = url.searchParams.get('token') || '';
  if (!env.SESSION_SECRET || !/^[0-9a-f]{64}$/.test(token)) return fail;
  const hash = await sha256(token);
  const row = await env.DB.prepare('SELECT email FROM auth_tokens WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?')
    .bind(hash, Date.now())
    .first<{ email: string }>();
  if (!row) return fail;
  await env.DB.prepare('UPDATE auth_tokens SET used_at = ? WHERE token_hash = ?').bind(Date.now(), hash).run();
  const uid = await profileForEmail(env, row.email);
  return new Response(null, {
    status: 302,
    headers: { location: `${url.origin}/`, 'set-cookie': await sessionCookie(env, uid, req), 'cache-control': 'no-store' },
  });
}

async function admin(ctx: Ctx) {
  const { request: req, env } = ctx;
  if (!env.ADMIN_PASSWORD || !env.SESSION_SECRET) return err(500, 'Server configuration error');
  const body = await readJson<{ password?: unknown }>(req);
  if (await rateLimited(env, `admin-ip:${await clientKey(req, env)}`, 10, 3600_000)) return err(429, 'Too many attempts');
  const ok = typeof body?.password === 'string' && safeEqual(body.password, env.ADMIN_PASSWORD);
  if (!ok) {
    await new Promise((r) => setTimeout(r, 800)); // slow down guessing
    return err(401, 'Wrong password');
  }
  const row = await env.DB.prepare(
    "SELECT p.id, p.email FROM user_roles r JOIN profiles p ON p.id = r.user_id WHERE r.role = 'admin' ORDER BY p.created_at LIMIT 1",
  ).first<{ id: string; email: string }>();
  if (!row) return err(500, 'No admin account in user_roles');
  return json({ user: { id: row.id, email: row.email } }, 200, { 'set-cookie': await sessionCookie(env, row.id, req) });
}

async function profile(ctx: Ctx) {
  const { request: req, env } = ctx;
  const u = await getUser(req, env);
  if (!u) return err(401, 'Not logged in');
  const body = await readJson<{ username?: unknown }>(req);
  const name = typeof body?.username === 'string' ? body.username.replace(/[<>]/g, '').trim() : '';
  if (!name || name.length > 30) return err(422, 'Username must be 1-30 characters');
  await env.DB.prepare('UPDATE profiles SET username = ?, updated_at = ? WHERE id = ?').bind(name, nowIso(), u.id).run();
  return json({ ok: true, username: name });
}

export const onRequest: PagesFunction<Env, 'action'> = async (ctx) => {
  const action = String(ctx.params.action);
  const m = ctx.request.method;
  try {
    if (action === 'me' && m === 'GET') return await me(ctx as Ctx);
    if (action === 'callback' && m === 'GET') return await callback(ctx as Ctx);
    if (m !== 'POST') return err(405, 'Method not allowed');
    if (action === 'request') return await request(ctx as Ctx);
    if (action === 'verify') return await verify(ctx as Ctx);
    if (action === 'admin') return await admin(ctx as Ctx);
    if (action === 'profile') return await profile(ctx as Ctx);
    if (action === 'logout') return json({ ok: true }, 200, { 'set-cookie': clearSessionCookie(ctx.request) });
    return err(404, 'Not found');
  } catch (e) {
    console.log(`auth/${action} failed: ${(e as Error).message}`);
    return err(500, 'Server error');
  }
};
