const CACHE_PREFIX = 'school-portal-dashboard-data:v1:';
export const DASHBOARD_DATA_CHANGED_EVENT = 'school-portal:dashboard-data-changed';

function cacheKey(scope: string, resource: string) {
  return `${CACHE_PREFIX}${encodeURIComponent(scope)}:${encodeURIComponent(resource)}`;
}

export function readDashboardData<T>(scope: string, resource: string): T | null {
  if (!scope || typeof window === 'undefined') return null;
  try {
    const stored = window.sessionStorage.getItem(cacheKey(scope, resource));
    return stored === null ? null : JSON.parse(stored) as T;
  } catch (error) {
    console.warn('Dashboard cache could not be read.', error);
    return null;
  }
}

export function writeDashboardData<T>(scope: string, resource: string, data: T) {
  if (!scope || typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(cacheKey(scope, resource), JSON.stringify(data));
  } catch (error) {
    console.warn('Dashboard cache could not be saved.', error);
  }
}

export function clearDashboardDataCache() {
  if (typeof window === 'undefined') return;
  try {
    for (let index = window.sessionStorage.length - 1; index >= 0; index -= 1) {
      const key = window.sessionStorage.key(index);
      if (key?.startsWith(CACHE_PREFIX)) window.sessionStorage.removeItem(key);
    }
  } catch (error) {
    console.warn('Dashboard cache could not be cleared.', error);
  }
}
