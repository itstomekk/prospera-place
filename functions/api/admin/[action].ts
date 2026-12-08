/**
 * /api/admin/<action> — admin bulk import (replaces the parse-listings and save-listings edge functions).
 *
 *   POST /api/admin/parse-listings {rawText}
 *     Workers AI turns pasted notes into listing objects. Past one-off events are dropped; entries whose
 *     name matches an approved listing are merged into it (only empty fields are filled, and a longer
 *     long_description wins), the rest come back for review.
 *     200 {listings, expiredCount, totalParsed, duplicateCount, mergedCount}
 *   POST /api/admin/save-listings {listings}
 *     Inserts reviewed listings as approved, attributed to the admin. Same-name listings are skipped.
 *     200 {insertedCount, duplicateCount, duplicates}
 * The old functions sent the whole name list to the model for dedup; here dedup runs in code instead,
 * which keeps the prompt small enough for a Workers AI model.
 */
import {
  type Ctx, type Env, LISTING_FIELDS, cleanListing, err, getUser, insertRow, json, nowIso, readJson, updateStmt, uuid,
} from '../../../server/lib';

const DEFAULT_MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
const norm = (s: unknown) => String(s ?? '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

function systemPrompt(today: string) {
  return `You are a listing parser for a community marketplace database. Parse the raw text into an array of listing objects.

The input may come in various formats:
- Structured with "field: value" lines
- Semi-structured with a title line followed by field lines
- Freeform text describing listings
- A header/title for each listing (like "Name — Description" or just a standalone name) followed by fields on subsequent lines

Each listing object MUST use these exact database column names (snake_case):
- name (string, required) — listing title
- author_name (string, optional) — the person or business behind the listing
- category (string, required) — one of: goods, services, events, jobs, announcements, forum
- short_description (string, required)
- long_description (string, optional)
- location (string, optional)
- website (string, optional)
- instagram (string, optional — just the handle without @)
- email (string, optional)
- phone_number (string, optional)
- base_price_usd (number, optional)
- accepts_btc (boolean, default false)
- tags (string array, optional)
- goods_condition (string, optional) — new, used, refurbished
- goods_availability (string, optional) — in_stock, made_to_order, limited, pre_order
- unit_label (string, optional)
- shipping_options (string, optional)
- service_type (string, optional)
- service_mode (string, optional) — remote, onsite, hybrid
- rate_unit (string, optional) — per_hour, per_day, per_project, retainer
- event_date (string, optional) — YYYY-MM-DD format
- event_time (string, optional) — HH:MM format
- event_end_time (string, optional) — HH:MM format
- event_host (string, optional)
- is_recurring (boolean, optional)
- recurring_pattern (string, optional)
- cta_link (string, optional)
- job_type (string, optional) — full_time, part_time, contract, internship, looking_for_partner, volunteering
- work_mode (string, optional) — onsite, remote, hybrid
- salary_range_usd_min (number, optional)
- salary_range_usd_max (number, optional)
- application_deadline (string, optional) — YYYY-MM-DD

IMPORTANT RULES:
1. Ignore any fields not in the schema (like "source").
2. Strip any warning/note lines (like ⚠ lines).
3. Clean instagram handles — remove @ prefix.
4. Today's date is ${today}. For events with event_date in the past (before today), set a field "_expired": true.
5. Return ONLY a valid JSON array. No markdown fences, no explanatory text.
6. Ignore header/title lines that describe the document itself (e.g. "Agora Próspera — Listings").
7. Parse ALL listings from the text, even if only 1 or 2.`;
}

function extractArray(out: unknown): unknown[] {
  if (Array.isArray(out)) return out;
  if (out && typeof out === 'object') {
    const o = out as Record<string, unknown>;
    if ('response' in o) return extractArray(o.response);
    for (const v of Object.values(o)) if (Array.isArray(v)) return v;
  }
  let text = String(out ?? '').replace(/^```(?:json)?\s*/im, '').replace(/\s*```\s*$/im, '').trim();
  const start = text.indexOf('[');
  const end = text.lastIndexOf(']');
  if (start >= 0 && end > start) text = text.slice(start, end + 1);
  const parsed = JSON.parse(text);
  if (!Array.isArray(parsed)) throw new Error('AI returned non-array response');
  return parsed;
}

async function parse(ctx: Ctx) {
  const { request, env } = ctx;
  const body = await readJson<{ rawText?: unknown }>(request);
  const rawText = typeof body?.rawText === 'string' ? body.rawText.trim() : '';
  if (!rawText) return err(400, 'rawText is required');
  if (rawText.length > 30000) return err(422, 'rawText is too long (max 30000 characters)');
  if (!env.AI) return err(500, 'Workers AI binding missing');
  const today = new Date().toISOString().split('T')[0];
  const out = await env.AI.run((env.AI_MODEL || DEFAULT_MODEL) as Parameters<Ai['run']>[0], {
    messages: [
      { role: 'system', content: systemPrompt(today) },
      { role: 'user', content: rawText },
    ],
    temperature: 0.1,
    max_tokens: 8000,
  } as never);
  let all: Record<string, unknown>[];
  try {
    all = extractArray(out).filter((x) => x && typeof x === 'object') as Record<string, unknown>[];
  } catch (e) {
    console.log(`parse-listings: bad AI output: ${(e as Error).message}`);
    return err(502, 'Failed to parse AI response as JSON');
  }

  const { results: existing } = await env.DB.prepare(
    "SELECT * FROM listings WHERE status = 'approved'",
  ).all<Record<string, unknown>>();
  const byName = new Map(existing.map((e) => [norm(e.name), e]));

  const listings: Record<string, unknown>[] = [];
  let expiredCount = 0;
  let duplicateCount = 0;
  let mergedCount = 0;
  for (const l of all) {
    if (l._expired || (l.event_date && !l.is_recurring && String(l.event_date) < today)) {
      expiredCount++;
      continue;
    }
    const fields = Object.fromEntries(Object.entries(l).filter(([k]) => k in LISTING_FIELDS && k !== 'status'));
    const match = byName.get(norm(fields.name));
    if (!match) {
      listings.push(fields);
      continue;
    }
    duplicateCount++;
    const fill: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(fields)) {
      if (v == null || v === '' || k === 'name' || k === 'category' || k === 'short_description') continue;
      if (match[k] == null || match[k] === '') fill[k] = v;
    }
    if (typeof fields.long_description === 'string' && typeof match.long_description === 'string' &&
        fields.long_description.length > match.long_description.length) {
      fill.long_description = fields.long_description;
    }
    const [clean, problem] = cleanListing(fill);
    if (!problem && Object.keys(clean).length) {
      clean.updated_at = nowIso();
      await updateStmt(env, 'listings', String(match.id), clean).run();
      mergedCount++;
    }
  }
  return json({ listings, expiredCount, totalParsed: all.length, duplicateCount, mergedCount });
}

async function save(ctx: Ctx, adminId: string) {
  const { request, env } = ctx;
  const body = await readJson<{ listings?: unknown }>(request);
  const items = Array.isArray(body?.listings) ? (body!.listings as Record<string, unknown>[]) : [];
  if (!items.length) return err(400, 'No listings provided');
  if (items.length > 200) return err(422, 'At most 200 listings per batch');
  const { results } = await env.DB.prepare("SELECT name FROM listings WHERE status = 'approved'").all<{ name: string }>();
  const names = new Set(results.map((r) => String(r.name).toLowerCase().trim()));
  const duplicates: string[] = [];
  const rows: Record<string, unknown>[] = [];
  for (const raw of items) {
    if (!raw || typeof raw !== 'object') continue;
    const [fields, problem] = cleanListing(raw);
    if (problem) return err(422, `${String(raw.name ?? '?')}: ${problem}`);
    for (const k of ['name', 'short_description', 'category']) {
      if (!fields[k]) return err(422, `${String(raw.name ?? '?')}: ${k} is required`);
    }
    const key = String(fields.name).toLowerCase().trim();
    if (names.has(key)) {
      duplicates.push(String(fields.name));
      continue;
    }
    names.add(key);
    const t = nowIso();
    rows.push({ id: uuid(), ...fields, status: 'approved', user_id: adminId, created_at: t, updated_at: t });
  }
  for (const r of rows) await insertRow(env, 'listings', r);
  return json({ insertedCount: rows.length, duplicateCount: duplicates.length, duplicates });
}

export const onRequestPost: PagesFunction<Env, 'action'> = async (ctx) => {
  const c = ctx as unknown as Ctx;
  try {
    const u = await getUser(ctx.request, ctx.env);
    if (!u) return err(401, 'Unauthorized');
    if (!u.isAdmin) return err(403, 'Admin access required');
    const action = String(ctx.params.action);
    if (action === 'parse-listings') return await parse(c);
    if (action === 'save-listings') return await save(c, u.id);
    return err(404, 'Not found');
  } catch (e) {
    console.log(`admin failed: ${(e as Error).message}`);
    return err(500, (e as Error).message || 'Server error');
  }
};
