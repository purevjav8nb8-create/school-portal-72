import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const tabAuthStorageKey = `school-portal-auth-${createStorageId()}`;
const tabStoragePrefix = 'school-portal-auth-session:';
const memoryStorage = new Map<string, string>();

function createStorageId() {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

function getProjectRef() {
  try {
    return new URL(supabaseUrl).hostname.split('.')[0];
  } catch {
    return '';
  }
}

function getPersistedStorageKey(key: string) {
  const suffix = key.startsWith(tabAuthStorageKey)
    ? key.slice(tabAuthStorageKey.length) || ':session'
    : key;
  return `${tabStoragePrefix}${suffix}`;
}

const tabAuthStorage = {
  getItem(key: string) {
    const persistedKey = getPersistedStorageKey(key);
    if (typeof window === 'undefined') return memoryStorage.get(persistedKey) ?? null;

    try {
      const currentValue = window.sessionStorage.getItem(persistedKey);
      if (currentValue !== null) return currentValue;

      const projectRef = getProjectRef();
      if (key !== tabAuthStorageKey || !projectRef) return memoryStorage.get(persistedKey) ?? null;

      const legacyKey = `sb-${projectRef}-auth-token`;
      const legacyValue = window.localStorage.getItem(legacyKey);
      if (legacyValue === null) return memoryStorage.get(persistedKey) ?? null;

      window.sessionStorage.setItem(persistedKey, legacyValue);
      window.localStorage.removeItem(legacyKey);
      return legacyValue;
    } catch (error) {
      console.warn('Tab authentication storage could not be read.', error);
      return memoryStorage.get(persistedKey) ?? null;
    }
  },
  setItem(key: string, value: string) {
    const persistedKey = getPersistedStorageKey(key);
    if (typeof window !== 'undefined') {
      try {
        window.sessionStorage.setItem(persistedKey, value);
        memoryStorage.delete(persistedKey);
        return;
      } catch (error) {
        console.warn('Tab authentication storage could not be saved.', error);
      }
    }
    memoryStorage.set(persistedKey, value);
  },
  removeItem(key: string) {
    const persistedKey = getPersistedStorageKey(key);
    memoryStorage.delete(persistedKey);
    if (typeof window === 'undefined') return;

    try {
      window.sessionStorage.removeItem(persistedKey);
    } catch (error) {
      console.warn('Tab authentication storage could not be cleared.', error);
    }
  },
};

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: tabAuthStorage,
    storageKey: tabAuthStorageKey,
  },
});
