'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../../../lib/supabaseClient';
import { DASHBOARD_DATA_CHANGED_EVENT } from '../../../lib/dashboardDataCache';
import { DashboardCategory } from '../types';
import { countUnreadItems, fetchNotificationItems, NotificationItem, readReadItems } from './notificationData';

export type NotificationCounts = Partial<Record<DashboardCategory, number>>;

const emptyItems: NotificationItem[] = [];

export function useNotifications(role: 'admin' | 'manager' | 'teacher', enabled = true) {
  const notificationsEnabled = enabled;
  const [items, setItems] = useState<NotificationItem[]>(emptyItems);
  const [counts, setCounts] = useState<NotificationCounts>({});
  const [unreadItems, setUnreadItems] = useState<Set<string>>(new Set());
  const [errorMessage, setErrorMessage] = useState('');
  const activeStorageKey = useRef('');
  const itemsLoaded = useRef(false);
  const pendingReadItems = useRef(new Set<string>());

  const load = useCallback(async (isActive: () => boolean) => {
    if (!notificationsEnabled) return;
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const mockToken = window.localStorage.getItem('school-portal-mock-token');
      const accessToken = session?.access_token ?? mockToken;
      if (!accessToken) return;
      const currentScope = session?.user.id ?? mockToken?.replace(/^mock:/, '') ?? 'unknown';
      const currentStorageKey = `school-portal-notifications-${role}-${currentScope}`;
      const legacyManagerStorageKey = `school-portal-notifications-admin-${currentScope}`;
      if (activeStorageKey.current !== currentStorageKey) itemsLoaded.current = false;
      activeStorageKey.current = currentStorageKey;
      const unique = await fetchNotificationItems(role, accessToken);
      const hasCurrentReadState = window.localStorage.getItem(currentStorageKey) !== null;
      const read = hasCurrentReadState
        ? readReadItems(currentStorageKey)
        : role === 'manager'
          ? readReadItems(legacyManagerStorageKey)
          : new Set<string>();
      if (!hasCurrentReadState && role === 'manager' && read.size > 0) {
        window.localStorage.setItem(currentStorageKey, JSON.stringify([...read]));
      }
      pendingReadItems.current.forEach((itemKey) => read.add(itemKey));
      if (pendingReadItems.current.size > 0) {
        window.localStorage.setItem(currentStorageKey, JSON.stringify([...read]));
        pendingReadItems.current.clear();
      }
      if (!isActive()) return;
      setItems(unique);
      setCounts(countUnreadItems(unique, read));
      setUnreadItems(new Set(unique
        .filter((item) => !read.has(`${item.category}:${item.id}`))
        .map((item) => `${item.category}:${item.id}`)));
      itemsLoaded.current = true;
      setErrorMessage('');
    } catch (error) {
      if (!isActive()) return;
      setErrorMessage(error instanceof Error
        ? `Мэдэгдлийн мэдээлэл шинэчлэгдсэнгүй: ${error.message}`
        : 'Мэдэгдлийн мэдээлэл шинэчлэгдсэнгүй.');
    }
  }, [notificationsEnabled, role]);

  useEffect(() => {
    if (!notificationsEnabled) return;
    let active = true;
    let loading = false;
    const refresh = async () => {
      if (!active || loading) return;
      loading = true;
      await load(() => active);
      loading = false;
    };
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    void refresh();
    window.addEventListener('focus', refreshWhenVisible);
    document.addEventListener('visibilitychange', refreshWhenVisible);
    window.addEventListener(DASHBOARD_DATA_CHANGED_EVENT, refreshWhenVisible);
    return () => {
      active = false;
      window.removeEventListener('focus', refreshWhenVisible);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
      window.removeEventListener(DASHBOARD_DATA_CHANGED_EVENT, refreshWhenVisible);
    };
  }, [notificationsEnabled, load]);

  const markItemRead = useCallback((category: DashboardCategory, id: string) => {
    if (!notificationsEnabled) return;
    const itemKey = `${category}:${id}`;
    const currentStorageKey = activeStorageKey.current;
    if (!currentStorageKey || !itemsLoaded.current) {
      pendingReadItems.current.add(itemKey);
      return;
    }
    const read = readReadItems(currentStorageKey);
    read.add(itemKey);
    window.localStorage.setItem(currentStorageKey, JSON.stringify([...read]));
    setCounts(countUnreadItems(items, read));
    setUnreadItems(new Set(items
      .filter((item) => !read.has(`${item.category}:${item.id}`))
      .map((item) => `${item.category}:${item.id}`)));
  }, [items, notificationsEnabled]);

  return { counts, unreadItems, errorMessage, markItemRead };
}
