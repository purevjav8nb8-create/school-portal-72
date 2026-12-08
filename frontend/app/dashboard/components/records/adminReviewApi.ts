import { backendBaseUrl, fetchWithAuth } from '../../../../lib/backendApi';
import { supabase } from '../../../../lib/supabaseClient';
import { DASHBOARD_DATA_CHANGED_EVENT } from '../../../../lib/dashboardDataCache';

const responseCache = new Map<string, Map<string, string>>();

function cacheForUser(userId: string) {
  let cache = responseCache.get(userId);
  if (!cache) {
    cache = new Map<string, string>();
    responseCache.set(userId, cache);
  }
  return cache;
}

export function invalidateAdminReviewCache(userId?: string) {
  if (userId) responseCache.delete(userId);
  else responseCache.clear();
}

if (typeof window !== 'undefined') {
  window.addEventListener(DASHBOARD_DATA_CHANGED_EVENT, () => invalidateAdminReviewCache());
}

let activeUserId: string | null = null;
supabase.auth.onAuthStateChange((_event, session) => {
  const nextUserId = session?.user.id ?? null;
  if (activeUserId && nextUserId !== activeUserId) invalidateAdminReviewCache();
  activeUserId = nextUserId;
});

async function authenticatedFetch(path: string, options: RequestInit = {}): Promise<Response> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('Дахин нэвтэрнэ үү.');

  const headers = new Headers(options.headers);
  headers.set('Authorization', `Bearer ${session.access_token}`);
  return fetchWithAuth(`${backendBaseUrl}${path}`, { ...options, headers });
}

export async function adminReviewRequest<T>(
  path: string,
  method = 'GET',
  body?: object,
  requestOptions: RequestInit = {},
): Promise<T> {
  const normalizedMethod = method.toUpperCase();
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('Дахин нэвтэрнэ үү.');
  if (activeUserId && activeUserId !== session.user.id) invalidateAdminReviewCache();
  activeUserId = session.user.id;
  const userCache = cacheForUser(session.user.id);
  if (normalizedMethod === 'GET') {
    const cached = userCache.get(path);
    if (cached !== undefined) return JSON.parse(cached) as T;
  }

  const response = await authenticatedFetch(path, {
    ...requestOptions,
    method: normalizedMethod,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) throw await adminReviewResponseError(response, 'Хүсэлт амжилтгүй боллоо.');
  if (normalizedMethod !== 'GET') invalidateAdminReviewCache(session.user.id);
  const result = await response.text();
  if (normalizedMethod === 'GET') userCache.set(path, result);
  return result ? JSON.parse(result) as T : undefined as T;
}

export async function adminReviewResponseError(response: Response, fallback: string): Promise<Error> {
  const result: unknown = await response.json();
  const detail = result && typeof result === 'object' && 'detail' in result && typeof result.detail === 'string'
    ? result.detail
    : fallback;
  return new Error(detail);
}

export { authenticatedFetch as adminReviewFetch };
