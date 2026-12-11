import { supabase } from './supabaseClient';
import { clearDashboardDataCache, DASHBOARD_DATA_CHANGED_EVENT } from './dashboardDataCache';

const configuredBackendUrl = process.env.NEXT_PUBLIC_BACKEND_URL?.trim().replace(/\/+$/, '');
const isLoopbackBackend = /^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/i.test(configuredBackendUrl ?? '');
const defaultBackendUrl = process.env.NODE_ENV === 'development'
  ? 'http://127.0.0.1:8000'
  : 'https://porta72.onrender.com';

export const backendBaseUrl = configuredBackendUrl && !(process.env.NODE_ENV === 'production' && isLoopbackBackend)
  ? configuredBackendUrl
  : defaultBackendUrl;

const API_CACHE_PREFIX = 'school-portal-api-cache:v1:';
const API_CACHE_MAX_LENGTH = 500_000;
const cacheGenerations = new Map<string, number>();

type CachedResponse = {
  body: string;
  status: number;
  statusText: string;
};

let refreshInProgress: Promise<string | null> | null = null;

function cacheKey(scope: string, url: string) {
  return `${API_CACHE_PREFIX}${encodeURIComponent(scope)}:${encodeURIComponent(url)}`;
}

function markCachedConversationRead(scope: string, body: BodyInit | null | undefined) {
  if (typeof body !== 'string') return;
  let conversationId = '';
  try {
    const payload: unknown = JSON.parse(body);
    if (typeof payload === 'object' && payload !== null && 'conversation_id' in payload) {
      conversationId = String(payload.conversation_id);
    }
  } catch {
    return;
  }
  if (!conversationId) return;

  const url = `${backendBaseUrl}/api/teachers/chat/conversations`;
  const cached = readCachedResponse(scope, url);
  if (!cached) return;
  try {
    const conversations: unknown = JSON.parse(cached.body);
    if (!Array.isArray(conversations)) return;
    const updated = conversations.map((conversation) => {
      if (typeof conversation !== 'object'
        || conversation === null
        || !('conversation_id' in conversation)
        || conversation.conversation_id !== conversationId) {
        return conversation;
      }
      return { ...conversation, unread_count: 0, unread_message_ids: [] };
    });
    writeCachedResponse(scope, url, { ...cached, body: JSON.stringify(updated) });
  } catch (error) {
    console.warn('Cached chat conversation state could not be updated.', error);
  }
}

function readCachedResponse(scope: string, url: string): CachedResponse | null {
  const key = cacheKey(scope, url);
  try {
    let stored = window.localStorage.getItem(key);
    if (stored === null) {
      stored = window.sessionStorage.getItem(key);
      if (stored !== null) {
        try {
          window.localStorage.setItem(key, stored);
          window.sessionStorage.removeItem(key);
        } catch (error) {
          console.warn('Dashboard API cache could not be migrated.', error);
        }
      }
    }
    if (!stored) return null;
    const cached = JSON.parse(stored) as CachedResponse;
    if (typeof cached.body !== 'string' || typeof cached.status !== 'number') return null;
    return cached;
  } catch (error) {
    for (const storage of [window.localStorage, window.sessionStorage]) {
      try {
        storage.removeItem(key);
      } catch (storageError) {
        console.warn('Dashboard API cache entry could not be removed.', storageError);
      }
    }
    console.warn('Dashboard API cache could not be read.', error);
    return null;
  }
}

function writeCachedResponse(scope: string, url: string, cached: CachedResponse) {
  const key = cacheKey(scope, url);
  if (cached.body.length > API_CACHE_MAX_LENGTH) {
    window.localStorage.removeItem(key);
    window.sessionStorage.removeItem(key);
    return;
  }
  const serialized = JSON.stringify(cached);
  try {
    window.localStorage.setItem(key, serialized);
    window.sessionStorage.removeItem(key);
  } catch (error) {
    try {
      window.sessionStorage.setItem(key, serialized);
      console.warn('Dashboard API cache was saved to the current session only.', error);
    } catch (fallbackError) {
      console.warn('Dashboard API cache could not be saved.', fallbackError);
    }
  }
}

function clearAllCachedResponses() {
  if (typeof window === 'undefined') return;
  cacheGenerations.forEach((generation, scope) => {
    cacheGenerations.set(scope, generation + 1);
  });
  for (const storage of [window.localStorage, window.sessionStorage]) {
    try {
      for (let index = storage.length - 1; index >= 0; index -= 1) {
        const key = storage.key(index);
        if (key?.startsWith(API_CACHE_PREFIX)) storage.removeItem(key);
      }
    } catch (error) {
      console.warn('Dashboard API cache could not be cleared.', error);
    }
  }
}

function clearCachedResponses(scope: string) {
  if (typeof window === 'undefined') return;
  cacheGenerations.set(scope, (cacheGenerations.get(scope) ?? 0) + 1);
  const prefix = `${API_CACHE_PREFIX}${encodeURIComponent(scope)}:`;
  for (const storage of [window.localStorage, window.sessionStorage]) {
    try {
      for (let index = storage.length - 1; index >= 0; index -= 1) {
        const key = storage.key(index);
        if (key?.startsWith(prefix)) storage.removeItem(key);
      }
    } catch (error) {
      console.warn('Dashboard API cache could not be cleared.', error);
    }
  }
}

function invalidateDashboardCacheForScope(scope: string) {
  if (scope) clearCachedResponses(scope);
  clearDashboardDataCache();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(DASHBOARD_DATA_CHANGED_EVENT));
  }
}

export async function invalidateDashboardCache() {
  const { data: { session }, error } = await supabase.auth.getSession();
  if (error) throw new Error('Нэвтрэх эрхийг шалгаж чадсангүй.');
  const mockToken = typeof window === 'undefined' ? null : window.localStorage.getItem('school-portal-mock-token');
  invalidateDashboardCacheForScope(getCacheScope(session, mockToken));
}

function getCacheScope(
  session: Awaited<ReturnType<typeof supabase.auth.getSession>>['data']['session'],
  mockToken: string | null,
) {
  if (!session) return mockToken?.replace(/^mock:/, '') ?? '';
  const metadata = session.user.app_metadata ?? {};
  const bands = Array.isArray(metadata.manager_bands)
    ? metadata.manager_bands.filter((band): band is string => typeof band === 'string').sort().join(',')
    : '';
  return [
    session.user.id,
    String(metadata.role ?? ''),
    String(metadata.manager_unit ?? ''),
    bands,
  ].join(':');
}

supabase.auth.onAuthStateChange((event) => {
  if (event !== 'SIGNED_OUT') return;
  clearAllCachedResponses();
  clearDashboardDataCache();
});

function toCachedResponse(cached: CachedResponse) {
  return new Response(cached.body, {
    status: cached.status,
    statusText: cached.statusText,
    headers: { 'Content-Type': 'application/json' },
  });
}

function shouldCacheRequest(method: string, url: string) {
  if (method !== 'GET' || typeof window === 'undefined') return false;
  const parsedUrl = new URL(url, window.location.origin);
  return parsedUrl.origin === new URL(backendBaseUrl).origin;
}

async function refreshAccessToken(): Promise<string | null> {
  if (!refreshInProgress) {
    refreshInProgress = supabase.auth.refreshSession()
      .then(({ data, error }) => {
        if (error) throw error;
        return data.session?.access_token ?? null;
      })
      .finally(() => {
        refreshInProgress = null;
      });
  }
  return refreshInProgress;
}

async function handleUnauthorizedResponse(response: Response): Promise<Response> {
  if (response.status !== 401 || typeof window === 'undefined') return response;
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
  window.localStorage.removeItem('school-portal-mock-token');
  window.location.assign('/');
  return response;
}

async function sendWithAuth(
  input: RequestInfo | URL,
  init: RequestInit,
  session: Awaited<ReturnType<typeof supabase.auth.getSession>>['data']['session'],
  mockToken: string | null,
  accessToken: string,
): Promise<Response> {
  const send = (token: string) => {
    const headers = new Headers(init.headers);
    headers.set('Authorization', `Bearer ${token}`);
    return fetch(input, { ...init, headers });
  };
  const response = await send(accessToken);
  if (response.status !== 401) return response;
  if (!session) return mockToken ? handleUnauthorizedResponse(response) : response;

  const retryWithCurrentSession = async () => {
    const { data: { session: currentSession }, error: currentSessionError } = await supabase.auth.getSession();
    if (currentSessionError) throw currentSessionError;
    if (currentSession?.access_token && currentSession.access_token !== accessToken) {
      return send(currentSession.access_token);
    }
    return null;
  };

  const currentSessionResponse = await retryWithCurrentSession();
  if (currentSessionResponse && currentSessionResponse.status !== 401) return currentSessionResponse;

  try {
    const refreshedToken = await refreshAccessToken();
    const refreshedResponse = refreshedToken
      ? await send(refreshedToken)
      : currentSessionResponse ?? response;
    return handleUnauthorizedResponse(refreshedResponse);
  } catch (refreshError) {
    const changedSessionResponse = await retryWithCurrentSession();
    if (changedSessionResponse && changedSessionResponse.status !== 401) return changedSessionResponse;
    throw refreshError;
  }
}

export async function fetchWithAuth(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const { data: { session }, error } = await supabase.auth.getSession();
  if (error) throw new Error('Нэвтрэх эрхийг шалгаж чадсангүй. Дахин нэвтэрнэ үү.');
  const mockToken = typeof window === 'undefined' ? null : window.localStorage.getItem('school-portal-mock-token');
  const accessToken = session?.access_token ?? mockToken;
  if (!accessToken) throw new Error('Нэвтрэх эрх дууссан байна. Дахин нэвтэрнэ үү.');

  const request = input instanceof Request ? input : null;
  const method = (init.method ?? request?.method ?? 'GET').toUpperCase();
  const requestCache = init.cache ?? request?.cache;
  const url = input instanceof Request ? input.url : input.toString();
  const scope = getCacheScope(session, mockToken);
  const bypassCache = requestCache === 'no-store' || requestCache === 'reload' || requestCache === 'no-cache';
  const requestPath = new URL(url, window.location.origin).pathname;
  const isTeacherDirectoryRequest = requestPath === '/api/teachers';
  const cacheable = !bypassCache
    && !isTeacherDirectoryRequest
    && !!scope
    && shouldCacheRequest(method, url);
  const cached = cacheable ? readCachedResponse(scope, url) : null;

  if (cached) {
    return toCachedResponse(cached);
  }

  const generation = cacheGenerations.get(scope) ?? 0;
  if (cacheable) cacheGenerations.set(scope, generation);
  const response = await sendWithAuth(input, init, session, mockToken, accessToken);
  if (method !== 'GET' && response.ok && scope) {
    const requestPath = new URL(url, backendBaseUrl).pathname;
    if (requestPath.endsWith('/chat/read')) {
      markCachedConversationRead(scope, init.body ?? request?.body);
    } else {
      invalidateDashboardCacheForScope(scope);
    }
  }
  if (cacheable
    && response.ok
    && response.headers.get('content-type')?.includes('application/json')
    && generation === (cacheGenerations.get(scope) ?? 0)) {
    const body = await response.clone().text();
    writeCachedResponse(scope, url, {
      body,
      status: response.status,
      statusText: response.statusText,
    });
  }
  return response;
}