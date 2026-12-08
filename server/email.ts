import type { Env } from './lib';

/**
 * Send one email through the Resend HTTP API.
 * Without RESEND_API_KEY (or EMAIL_FROM) nothing is sent: the call logs and returns false,
 * so the request that triggered it still succeeds.
 */
export async function sendEmail(env: Env, to: string, subject: string, text: string, html: string): Promise<boolean> {
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) {
    console.log(`email skipped (RESEND_API_KEY/EMAIL_FROM not set): "${subject}"`);
    return false;
  }
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({ from: env.EMAIL_FROM, to: [to], subject, text, html }),
    });
    if (!res.ok) {
      console.log(`email failed: Resend ${res.status} ${(await res.text()).slice(0, 200)}`);
      return false;
    }
    return true;
  } catch (e) {
    console.log(`email failed: ${(e as Error).message}`);
    return false;
  }
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export function loginEmail(link: string, code: string): { subject: string; text: string; html: string } {
  const subject = `Your .Place sign-in code: ${code}`;
  const text = `Sign in to .Place\n\nOpen this link to sign in:\n${link}\n\nOr enter this code: ${code}\n\nThe link and code expire in 60 minutes. If you did not ask for this, ignore this email.`;
  const html = `<div style="font-family:system-ui,sans-serif;max-width:480px;margin:auto;color:#222">
<h2 style="margin:0 0 12px">Sign in to .Place</h2>
<p><a href="${esc(link)}" style="display:inline-block;padding:10px 16px;background:#222;color:#fff;text-decoration:none;border-radius:6px">Sign in</a></p>
<p>Or enter this code: <strong style="font-size:20px;letter-spacing:3px">${esc(code)}</strong></p>
<p style="color:#666;font-size:13px">The link and code expire in 60 minutes. If you did not ask for this, ignore this email.</p>
</div>`;
  return { subject, text, html };
}
