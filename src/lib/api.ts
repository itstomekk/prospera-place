/**
 * api.ts — tiny client for the site's Pages Functions under /api (replaces the Supabase client).
 * Requests send the session cookie automatically (same origin). Errors throw an Error with the
 * server's message, so callers keep the old `if (error) throw error` flow.
 */

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const init: RequestInit = { method, credentials: "same-origin", headers: {} };
  if (body instanceof FormData) init.body = body;
  else if (body !== undefined) {
    init.body = JSON.stringify(body);
    (init.headers as Record<string, string>)["content-type"] = "application/json";
  }
  const res = await fetch(path, init);
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    /* empty or non-JSON body */
  }
  if (!res.ok) {
    const msg = (data as { error?: string } | null)?.error || `Request failed (${res.status})`;
    throw new ApiError(msg, res.status);
  }
  return data as T;
}

export const api = {
  get: <T>(path: string) => request<T>("GET", path),
  post: <T>(path: string, body?: unknown) => request<T>("POST", path, body ?? {}),
  patch: <T>(path: string, body: unknown) => request<T>("PATCH", path, body),
  del: <T>(path: string) => request<T>("DELETE", path),
};

/** Raw `listings` row as stored in D1 and returned by /api/listings (snake_case). */
export type ListingRow = Record<string, any>;

export interface CommentRow {
  id: string;
  author: string;
  content: string;
  created_at: string | null;
  user_id: string;
  listing_id: string;
}

export const listingsApi = {
  approved: () => api.get<ListingRow[]>("/api/listings"),
  latest: (n: number) => api.get<ListingRow[]>(`/api/listings?latest=${n}`),
  all: () => api.get<ListingRow[]>("/api/listings?all=1"),
  create: (row: ListingRow) => api.post<{ id: string; created_at: string }>("/api/listings", row),
  update: (id: string, fields: ListingRow) => api.patch<{ listing: ListingRow }>("/api/listings", { id, ...fields }),
  remove: (id: string) => api.del<{ ok: boolean }>(`/api/listings?id=${encodeURIComponent(id)}`),
};

export const commentsApi = {
  list: (listingId: string, opts: { desc?: boolean; limit?: number } = {}) =>
    api.get<CommentRow[]>(
      `/api/comments?listing_id=${encodeURIComponent(listingId)}${opts.desc ? "&order=desc" : ""}${opts.limit ? `&limit=${opts.limit}` : ""}`,
    ),
  add: (listingId: string, content: string, author?: string) =>
    api.post<{ comment: CommentRow }>("/api/comments", { listing_id: listingId, content, author }),
  likes: (listingId: string) =>
    api.get<{ counts: Record<string, number>; mine: string[] }>(`/api/comment-likes?listing_id=${encodeURIComponent(listingId)}`),
  toggleLike: (commentId: string) => api.post<{ added: boolean }>("/api/comment-likes", { comment_id: commentId }),
};

export const countsApi = {
  get: () => api.get<{ thumbs: Record<string, number>; comments: Record<string, number>; mine: string[] }>("/api/counts"),
  toggleThumb: (listingId: string, multiple: boolean) =>
    api.post<{ added: boolean }>("/api/thumbs", { listing_id: listingId, multiple }),
};

export interface MeResponse {
  user: { id: string; email: string | null } | null;
  profile: { id: string; email: string | null; username: string | null } | null;
  isAdmin: boolean;
}

export const authApi = {
  me: () => api.get<MeResponse>("/api/auth/me"),
  request: (email: string) => api.post<{ ok: boolean; emailSent: boolean }>("/api/auth/request", { email }),
  verify: (email: string, code: string) => api.post<{ user: { id: string; email: string } }>("/api/auth/verify", { email, code }),
  adminLogin: (password: string) => api.post<{ user: { id: string; email: string } }>("/api/auth/admin", { password }),
  logout: () => api.post<{ ok: boolean }>("/api/auth/logout"),
  updateUsername: (username: string) => api.post<{ ok: boolean; username: string }>("/api/auth/profile", { username }),
};
