import { backendBaseUrl, fetchWithAuth } from '../../../../lib/backendApi';

export async function chatRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetchWithAuth(`${backendBaseUrl}${path}`, {
    ...init,
    headers: {
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...init?.headers,
    },
  });
  let result: unknown;
  try {
    result = await response.json();
  } catch {
    throw new Error(`Чатын серверийн хариу буруу байна (${response.status}).`);
  }
  if (!response.ok) {
    const detail = typeof result === 'object' && result !== null && 'detail' in result
      ? String(result.detail)
      : 'Чатын хүсэлт амжилтгүй боллоо.';
    throw new Error(detail);
  }
  return result as T;
}
