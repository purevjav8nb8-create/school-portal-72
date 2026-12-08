'use client';

import { useEffect, useMemo, useState } from 'react';
import { createDefaultYear } from './academicScheduleUtils';
import { errorText } from './academicScheduleMessages';
import { DASHBOARD_DATA_CHANGED_EVENT } from '../../../lib/dashboardDataCache';
import {
  AcademicTerm,
  AcademicYear,
  ScheduleStatus,
  getScheduleStatus,
  listAcademicYears,
} from './schoolScheduleApi';

export default function useAcademicYearData(
  setErrorMessage: (message: string) => void,
  setSuccessMessage: (message: string) => void,
  skipScheduleStatus = false,
) {
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [draft, setDraft] = useState<AcademicYear>(() => createDefaultYear(2026));
  const [scopeDraft, setScopeDraft] = useState<Record<string, string>>({});
  const [yearText, setYearText] = useState('2026');
  const [loadingYears, setLoadingYears] = useState(true);
  const [selectedTermId, setSelectedTermId] = useState('');
  const [termStatuses, setTermStatuses] = useState<Record<string, ScheduleStatus>>({});
  const savedYear = years.find((item) => item.academic_year === draft.academic_year);
  const yearChoices = useMemo(() => {
    const values = new Set(years.map((item) => item.academic_year));
    if (!values.has(draft.academic_year)) values.add(draft.academic_year);
    return [...values].sort((first, second) => second.localeCompare(first));
  }, [draft.academic_year, years]);

  useEffect(() => {
    let active = true;
    const loadYears = (initializeDraft: boolean) => {
      void listAcademicYears()
        .then((result) => {
          if (!active) return;
          setYears(result);
          if (initializeDraft && result.length) {
            setDraft(result[0]);
            setYearText(result[0].academic_year.split('-')[0]);
          }
        })
        .catch((error: unknown) => {
          if (active) setErrorMessage(errorText(error, 'Хичээлийн жилүүд уншигдсангүй.'));
        })
        .finally(() => {
          if (active && initializeDraft) setLoadingYears(false);
        });
    };
    loadYears(true);
    const refresh = () => {
      if (document.visibilityState === 'visible') loadYears(false);
    };
    window.addEventListener(DASHBOARD_DATA_CHANGED_EVENT, refresh);
    return () => {
      active = false;
      window.removeEventListener(DASHBOARD_DATA_CHANGED_EVENT, refresh);
    };
  }, [setErrorMessage]);

  useEffect(() => {
    if (skipScheduleStatus) return;
    if (!savedYear) {
      setTermStatuses({});
      return;
    }
    let active = true;
    if (!selectedTermId && draft.terms.length) setSelectedTermId(draft.terms[0].id);
    setTermStatuses({});
    void Promise.all(draft.terms.map(async (term) => {
      try {
        return [term.id, await getScheduleStatus(draft.academic_year, term.id)] as const;
      } catch (error) {
        if (active) setErrorMessage(errorText(error, 'Хуваарийн төлөв уншигдсангүй.'));
        return [term.id, null] as const;
      }
    })).then((results) => {
      if (!active) return;
      setTermStatuses(Object.fromEntries(
        results.filter((item): item is readonly [string, ScheduleStatus] => item[1] !== null),
      ));
    });
    return () => { active = false; };
  }, [draft.academic_year, draft.terms, savedYear, selectedTermId, setErrorMessage, skipScheduleStatus]);

  const chooseYear = (academicYear: string) => {
    const existing = years.find((item) => item.academic_year === academicYear);
    const next = existing ?? createDefaultYear(Number(academicYear.split('-')[0]));
    setDraft(next);
    setSelectedTermId(next.terms[0]?.id ?? '');
    setScopeDraft({});
    setTermStatuses({});
    setYearText(academicYear.split('-')[0]);
    setErrorMessage('');
    setSuccessMessage('');
  };
  const createYear = () => {
    const startYear = Number(yearText);
    if (!/^\d{4}$/.test(yearText) || startYear < 1900 || startYear >= 2200) {
      setErrorMessage('Хичээлийн жилийн эхлэх оныг зөв оруулна уу.');
      return;
    }
    chooseYear(`${startYear}-${startYear + 1}`);
  };
  const updateTerm = (termId: string, updates: Partial<AcademicTerm>) => {
    setDraft((current) => ({
      ...current,
      terms: current.terms.map((term) => term.id === termId ? { ...term, ...updates } : term),
    }));
  };
  const updateTermGrades = (termId: string, value: string) => {
    setScopeDraft((current) => ({ ...current, [termId]: value }));
    setErrorMessage('');
  };

  return {
    years, setYears, draft, setDraft, scopeDraft, setScopeDraft, yearText, setYearText,
    loadingYears, savedYear, yearChoices, selectedTermId, setSelectedTermId,
    termStatuses, setTermStatuses, chooseYear, createYear, updateTerm, updateTermGrades,
  };
}

export type AcademicYearData = ReturnType<typeof useAcademicYearData>;
