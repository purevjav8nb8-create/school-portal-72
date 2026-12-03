import { backendBaseUrl, fetchWithAuth } from '../../../../lib/backendApi';
import { supabase } from '../../../../lib/supabaseClient';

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
): Promise<T> {
  const response = await authenticatedFetch(path, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) throw await adminReviewResponseError(response, 'Хүсэлт амжилтгүй боллоо.');
  return await response.json() as T;
}

export async function adminReviewResponseError(response: Response, fallback: string): Promise<Error> {
  const result: unknown = await response.json();
  const detail = result && typeof result === 'object' && 'detail' in result && typeof result.detail === 'string'
    ? result.detail
    : fallback;
  return new Error(detail);
}

export { authenticatedFetch as adminReviewFetch };
