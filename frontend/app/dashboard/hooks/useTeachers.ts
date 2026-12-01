import { useEffect, useRef, useState } from 'react';
import { backendBaseUrl, fetchWithAuth } from '../../../lib/backendApi';
import { Teacher } from '../types';

const apiUrl = backendBaseUrl;
const retryDelays = [500, 1500] as const;

type Level = 'none' | 'light' | 'records';

export function useTeachers(activeUnit: string, enabled = true, withRecords = false) {
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [errorMessage, setErrorMessage] = useState('');
  const loadedLevel = useRef<Level>('none');

  useEffect(() => {
    if (!enabled) return;
    const level: Level = withRecords ? 'records' : 'light';
    // Бүтэн өгөгдөл аль хэдийн ачаалагдсан бол, эсвэл ижил түвшин бол дахин татахгүй.
    if (loadedLevel.current === 'records' || loadedLevel.current === level) return;

    let active = true;
    const url = `${apiUrl}/api/teachers${withRecords ? '?include=records' : ''}`;
    const loadTeachers = async () => {
      for (let attempt = 0; attempt <= retryDelays.length; attempt += 1) {
        if (!active) return;
        try {
          const response = await fetchWithAuth(url);
          if (response.ok) {
            const records = await response.json() as Teacher[];
            if (active && Array.isArray(records)) {
              setTeachers(records);
              setErrorMessage('');
              loadedLevel.current = level;
            }
            return;
          }
          const result = await response.json().catch(() => ({}));
          const error = new Error(result.detail ?? `Багшийн жагсаалт уншигдсангүй (${response.status}).`);
          if (![502, 503, 504].includes(response.status) || attempt === retryDelays.length) throw error;
        } catch (error) {
          const retryable = error instanceof TypeError
            || (error instanceof Error && error.message.includes('Нэвтрэх эрхийг шалгаж чадсангүй'));
          if (!retryable || attempt === retryDelays.length) {
            if (active) setErrorMessage(error instanceof Error ? error.message : 'Багшийн жагсаалт уншигдсангүй.');
            return;
          }
        }
        await new Promise((resolve) => window.setTimeout(resolve, retryDelays[attempt]));
      }
    };
    void loadTeachers();
    return () => {
      active = false;
    };
  }, [enabled, withRecords]);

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