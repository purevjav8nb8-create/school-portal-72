const MOCK_TOKEN_KEY = 'school-portal-mock-token';

export function getMockSessionToken() {
  if (typeof window === 'undefined') return null;

  const token = window.sessionStorage.getItem(MOCK_TOKEN_KEY);
  if (token !== null) return token;

  const legacyToken = window.localStorage.getItem(MOCK_TOKEN_KEY);
  if (legacyToken === null) return null;

  window.sessionStorage.setItem(MOCK_TOKEN_KEY, legacyToken);
  window.localStorage.removeItem(MOCK_TOKEN_KEY);
  return legacyToken;
}

export function setMockSessionToken(token: string) {
  window.sessionStorage.setItem(MOCK_TOKEN_KEY, token);
  window.localStorage.removeItem(MOCK_TOKEN_KEY);
}

export function clearMockSessionToken() {
  if (typeof window === 'undefined') return;
  window.sessionStorage.removeItem(MOCK_TOKEN_KEY);
  window.localStorage.removeItem(MOCK_TOKEN_KEY);
}
