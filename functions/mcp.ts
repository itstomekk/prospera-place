/**
 * /mcp — port of the old read-only `mcp` edge function (Lovable mcp-js, two tools) as a minimal stateless
 * MCP server over Streamable HTTP: POST JSON-RPC, JSON answers, no sessions, no server-sent events.
 *   tools: search_listings {query?, category?, tag?, limit?}, get_listing {id}
 * Old URL: https://cwhrvvqpkmqcdkpyqktv.supabase.co/functions/v1/mcp   New: <site>/mcp
 * Approved listings only, the same columns the old tools returned.
 */
import { type Env, UUID_RE, listingOut } from '../server/lib';

// Listing links use SITE_URL from wrangler.toml (the one place the public address is set).
const siteUrl = (env: Env) => (env.SITE_URL || '').replace(/\/+$/, '');

const PROTOCOLS = ['2025-06-18', '2025-03-26', '2024-11-05'];
const CATEGORIES = ['goods', 'services', 'events', 'jobs', 'announcements', 'forum'];
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'content-type, accept, mcp-protocol-version, mcp-session-id, authorization',
  'access-control-allow-methods': 'POST, OPTIONS',
};
const SEARCH_COLUMNS =
  'id, name, category, short_description, long_description, location, website, instagram, email, phone_number, tags, event_date, event_time, base_price_usd, accepts_btc, author_name, created_at';

const TOOLS = [
  {
    name: 'search_listings',
    title: 'Search listings',
    description:
      'Search approved listings on .Place (Próspera community marketplace). Filter by category, tag, or free-text query across name and descriptions.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Free-text search across name, short and long description.' },
        category: { type: 'string', enum: CATEGORIES, description: 'Restrict to one category.' },
        tag: { type: 'string', description: 'Restrict to listings that include this tag.' },
        limit: { type: 'integer', minimum: 1, maximum: 50, description: 'Max results (default 20).' },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'get_listing',
    title: 'Get listing',
    description: 'Fetch full details for a single approved listing by its UUID.',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string', description: 'Listing UUID.' } },
      required: ['id'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  },
];

type Rpc = { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, any> };

class RpcError extends Error {
  constructor(public code: number, message: string) {
    super(message);
  }
}

const text = (t: string, isError = false) => ({ content: [{ type: 'text', text: t }], ...(isError ? { isError: true } : {}) });

async function searchListings(env: Env, a: Record<string, any>) {
  const where = ["status = 'approved'"];
  const binds: unknown[] = [];
  if (a.category !== undefined) {
    if (!CATEGORIES.includes(a.category)) throw new RpcError(-32602, 'category must be one of ' + CATEGORIES.join(', '));
    where.push('category = ?');
    binds.push(a.category);
  }
  if (a.tag !== undefined) {
    if (typeof a.tag !== 'string') throw new RpcError(-32602, 'tag must be a string');
    where.push('EXISTS (SELECT 1 FROM json_each(listings.tags) WHERE json_each.value = ?)');
    binds.push(a.tag);
  }
  if (a.query !== undefined) {
    if (typeof a.query !== 'string') throw new RpcError(-32602, 'query must be a string');
    const like = `%${a.query.replace(/[\\%_]/g, (c: string) => `\\${c}`)}%`;
    where.push("(name LIKE ? ESCAPE '\\' OR short_description LIKE ? ESCAPE '\\' OR long_description LIKE ? ESCAPE '\\')");
    binds.push(like, like, like);
  }
  const limit = a.limit === undefined ? 20 : Number(a.limit);
  if (!Number.isInteger(limit) || limit < 1 || limit > 50) throw new RpcError(-32602, 'limit must be an integer 1-50');
  const { results } = await env.DB.prepare(
    `SELECT ${SEARCH_COLUMNS} FROM listings WHERE ${where.join(' AND ')} ORDER BY created_at DESC LIMIT ?`,
  )
    .bind(...binds, limit)
    .all<Record<string, unknown>>();
  const items = results.map((r) => {
    const o = listingOut(r);
    for (const k of Object.keys(o)) if (!(k in r)) delete o[k];
    return { ...o, url: `${siteUrl(env)}/listing/${r.id}` };
  });
  return { ...text(JSON.stringify(items, null, 2)), structuredContent: { count: items.length, items } };
}

async function getListing(env: Env, a: Record<string, any>) {
  if (typeof a.id !== 'string') throw new RpcError(-32602, 'id is required');
  if (!UUID_RE.test(a.id)) return text('Listing not found.', true);
  const row = await env.DB.prepare("SELECT * FROM listings WHERE id = ? AND status = 'approved'").bind(a.id.toLowerCase()).first();
  if (!row) return text('Listing not found.', true);
  const listing = { ...listingOut(row), url: `${siteUrl(env)}/listing/${row.id}` };
  return { ...text(JSON.stringify(listing, null, 2)), structuredContent: { listing } };
}

async function dispatch(env: Env, m: Rpc): Promise<unknown> {
  switch (m.method) {
    case 'initialize': {
      const asked = String(m.params?.protocolVersion || '');
      return {
        protocolVersion: PROTOCOLS.includes(asked) ? asked : PROTOCOLS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'prospera-place-mcp', title: '.Place, Próspera Marketplace', version: '0.2.0' },
        instructions:
          'Read-only tools for the .Place community marketplace in Próspera, Roatán. Use `search_listings` to find goods, services, events, jobs, announcements, and forum posts; use `get_listing` to fetch full details for one listing by UUID.',
      };
    }
    case 'ping':
      return {};
    case 'tools/list':
      return { tools: TOOLS };
    case 'tools/call': {
      const name = m.params?.name;
      const args = m.params?.arguments && typeof m.params.arguments === 'object' ? m.params.arguments : {};
      if (name === 'search_listings') return searchListings(env, args);
      if (name === 'get_listing') return getListing(env, args);
      throw new RpcError(-32602, `Unknown tool: ${String(name)}`);
    }
    default:
      throw new RpcError(-32601, `Method not found: ${String(m.method)}`);
  }
}

const reply = (body: unknown, status = 200) =>
  new Response(body === null ? null : JSON.stringify(body), {
    status,
    headers: { ...CORS, ...(body === null ? {} : { 'content-type': 'application/json' }), 'cache-control': 'no-store' },
  });

async function one(env: Env, m: Rpc) {
  if (!m || typeof m !== 'object' || m.jsonrpc !== '2.0' || typeof m.method !== 'string') {
    return { jsonrpc: '2.0', id: m?.id ?? null, error: { code: -32600, message: 'Invalid Request' } };
  }
  const isNotification = m.id === undefined;
  try {
    const result = await dispatch(env, m);
    return isNotification ? null : { jsonrpc: '2.0', id: m.id, result };
  } catch (e) {
    if (isNotification) return null;
    const code = e instanceof RpcError ? e.code : -32603;
    if (!(e instanceof RpcError)) console.log(`mcp error: ${(e as Error).message}`);
    return { jsonrpc: '2.0', id: m.id, error: { code, message: e instanceof RpcError ? e.message : 'Internal error' } };
  }
}

export const onRequest: PagesFunction<Env> = async ({ request, env }) => {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (request.method !== 'POST') return reply({ jsonrpc: '2.0', id: null, error: { code: -32000, message: 'Method not allowed: POST JSON-RPC only' } }, 405);
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return reply({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }, 400);
  }
  if (Array.isArray(body)) {
    if (!body.length || body.length > 20) return reply({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid Request' } }, 400);
    const out = (await Promise.all(body.map((m) => one(env, m as Rpc)))).filter(Boolean);
    return out.length ? reply(out) : reply(null, 202);
  }
  const out = await one(env, body as Rpc);
  return out ? reply(out) : reply(null, 202);
};
