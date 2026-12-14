'use client';

import { useEffect } from 'react';
import { invalidateDashboardCache } from './backendApi';
import { supabase } from './supabaseClient';

const VERSION_STORAGE_PREFIX = 'school-portal-dashboard-change-version:';

export default function useDashboardDataSync() {
  useEffect(() => {
    let active = true;
    let syncing = false;
    let userId = '';
    let channel: ReturnType<typeof supabase.channel> | null = null;
    const channelName = `school-portal-dashboard-cache-version-${crypto.randomUUID()}`;

    const applyVersion = async (version: string) => {
      if (!userId || !active) return;
      const storageKey = `${VERSION_STORAGE_PREFIX}${userId}`;
      if (window.localStorage.getItem(storageKey) === version) return;
      await invalidateDashboardCache();
      window.localStorage.setItem(storageKey, version);
    };

    const syncVersion = async () => {
      if (!active || syncing || document.visibilityState !== 'visible') return;
      syncing = true;
      try {
        const { data: { session }, error: sessionError } = await supabase.auth.getSession();
        if (sessionError) throw sessionError;
        if (!active || !session) return;
        userId = session.user.id;

        const { data, error } = await supabase
          .from('dashboard_cache_version')
          .select('version')
          .eq('id', 1)
          .maybeSingle();
        if (error) throw error;
        if (!data) throw new Error('Dashboard cache version row is missing.');
        await applyVersion(String(data.version));
        if (!active) return;

        if (!channel) {
          channel = supabase
            .channel(channelName)
            .on(
              'postgres_changes',
              {
                event: 'UPDATE',
                schema: 'public',
                table: 'dashboard_cache_version',
                filter: 'id=eq.1',
              },
              (payload) => {
                const nextVersion = (payload.new as { version?: number | string }).version;
                if (nextVersion === undefined) {
                  console.error('Dashboard cache version update did not include a version.');
                  return;
                }
                void applyVersion(String(nextVersion)).catch((syncError: unknown) => {
                  console.error('Dashboard data cache could not be refreshed.', syncError);
                });
              },
            )
            .subscribe((status, subscriptionError) => {
              if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
                console.error('Dashboard realtime subscription failed.', subscriptionError ?? status);
              }
            });
        }
      } catch (error) {
        console.error('Dashboard data version could not be synchronized.', error);
      } finally {
        syncing = false;
      }
    };

    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') void syncVersion();
    };
    void syncVersion();
    window.addEventListener('focus', refreshWhenVisible);
    window.addEventListener('online', refreshWhenVisible);
    document.addEventListener('visibilitychange', refreshWhenVisible);
    return () => {
      active = false;
      window.removeEventListener('focus', refreshWhenVisible);
      window.removeEventListener('online', refreshWhenVisible);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
      if (channel) void supabase.removeChannel(channel);
    };
  }, []);
}
