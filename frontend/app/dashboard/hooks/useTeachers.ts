import { useEffect, useRef, useState } from 'react';
import { backendBaseUrl, fetchWithAuth } from '../../../lib/backendApi';
import {
  DASHBOARD_DATA_CHANGED_EVENT,
  readDashboardData,
  writeDashboardData,
} from '../../../lib/dashboardDataCache';
import { Teacher } from '../types';

const apiUrl = backendBaseUrl;
const retryDelays = [500, 1500] as const;

type Level = 'none' | 'light' | 'records';

export function useTeachers(activeUnit: string, enabled = true, withRecords = false, cacheScope = '') {
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [errorMessage, setErrorMessage] = useState('');
  const loadedLevel = useRef<Level>('none');

  useEffect(() => {
    if (!enabled || !cacheScope) return;

    let active = true;
    let refreshing = false;
    const level: Level = withRecords || loadedLevel.current === 'records' ? 'records' : 'light';
    const resource = `teachers:${level}`;
    const cachedTeachers = readDashboardData<Teacher[]>(cacheScope, resource);
    if (cachedTeachers) {
      setTeachers(cachedTeachers);
      loadedLevel.current = level;
    }

    const url = `${apiUrl}/api/teachers${level === 'records' ? '?include=records' : ''}`;
    const loadTeachers = async (forceRefresh = false) => {
      if (refreshing || document.visibilityState !== 'visible') return;
      refreshing = true;
      for (let attempt = 0; attempt <= retryDelays.length; attempt += 1) {
        if (!active) break;
        try {
          const response = await fetchWithAuth(url, forceRefresh ? { cache: 'no-store' } : {});
          if (response.ok) {
            const records = await response.json() as Teacher[];
            if (active && Array.isArray(records)) {
              setTeachers((current) =>
                JSON.stringify(current) === JSON.stringify(records) ? current : records,
              );
              writeDashboardData(cacheScope, resource, records);
              setErrorMessage('');
              loadedLevel.current = level;
            }
            break;
          }
          const result = await response.json().catch(() => ({}));
          const error = new Error(result.detail ?? `Багшийн жагсаалт уншигдсангүй (${response.status}).`);
          if (![502, 503, 504].includes(response.status) || attempt === retryDelays.length) throw error;
        } catch (error) {
          const retryable = error instanceof TypeError
            || (error instanceof Error && error.message.includes('Нэвтрэх эрхийг шалгаж чадсангүй'));
          if (!retryable || attempt === retryDelays.length) {
            if (active) setErrorMessage(error instanceof Error ? error.message : 'Багшийн жагсаалт уншигдсангүй.');
            break;
          }
        }
        if (attempt < retryDelays.length) {
          await new Promise((resolve) => window.setTimeout(resolve, retryDelays[attempt]));
        }
      }
      refreshing = false;
    };
    void loadTeachers();
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') void loadTeachers(true);
    };
    window.addEventListener('focus', refreshWhenVisible);
    window.addEventListener(DASHBOARD_DATA_CHANGED_EVENT, refreshWhenVisible);
    return () => {
      active = false;
      window.removeEventListener('focus', refreshWhenVisible);
      window.removeEventListener(DASHBOARD_DATA_CHANGED_EVENT, refreshWhenVisible);
    };
  }, [enabled, withRecords, cacheScope]);

  useEffect(() => {
    if (!cacheScope || loadedLevel.current === 'none') return;
    writeDashboardData(cacheScope, `teachers:${loadedLevel.current}`, teachers);
  }, [cacheScope, teachers]);

  const displayTeachers =
    activeUnit === 'НИЙТ'
      ? teachers
      : teachers.filter((teacher) => teacher.unit === activeUnit);

  return {
    teachers,
    setTeachers,
    displayTeachers,
    errorMessage,
  };
}