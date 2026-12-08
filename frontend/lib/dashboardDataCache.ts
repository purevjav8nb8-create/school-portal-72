const CACHE_PREFIX = 'school-portal-dashboard-data:v1:';
export const DASHBOARD_DATA_CHANGED_EVENT = 'school-portal:dashboard-data-changed';

function cacheKey(scope: string, resource: string) {
  return `${CACHE_PREFIX}${encodeURIComponent(scope)}:${encodeURIComponent(resource)}`;
}

export function readDashboardData<T>(scope: string, resource: string): T | null {
  if (!scope || typeof window === 'undefined') return null;
  const key = cacheKey(scope, resource);
  try {
    let stored = window.localStorage.getItem(key);
    if (stored === null) {
      stored = window.sessionStorage.getItem(key);
      if (stored !== null) {
        try {
          window.localStorage.setItem(key, stored);
          window.sessionStorage.removeItem(key);
        } catch (error) {
          console.warn('Dashboard cache could not be migrated.', error);
        }
      }
    }
    return stored === null ? null : JSON.parse(stored) as T;
  } catch (error) {
    console.warn('Dashboard cache could not be read.', error);
    return null;
  }
}

export function writeDashboardData<T>(scope: string, resource: string, data: T) {
  if (!scope || typeof window === 'undefined') return;
  const key = cacheKey(scope, resource);
  const serialized = JSON.stringify(data);
  try {
    window.localStorage.setItem(key, serialized);
    window.sessionStorage.removeItem(key);
  } catch (error) {
    try {
      window.sessionStorage.setItem(key, serialized);
      console.warn('Dashboard cache was saved to the current session only.', error);
    } catch (fallbackError) {
      console.warn('Dashboard cache could not be saved.', fallbackError);
    }
  }
}

export function clearDashboardDataCache() {
  if (typeof window === 'undefined') return;
  for (const storage of [window.localStorage, window.sessionStorage]) {
    try {
      for (let index = storage.length - 1; index >= 0; index -= 1) {
        const key = storage.key(index);
        if (key?.startsWith(CACHE_PREFIX)) storage.removeItem(key);
      }
    } catch (error) {
      console.warn('Dashboard cache could not be cleared.', error);
    }
  }
}
