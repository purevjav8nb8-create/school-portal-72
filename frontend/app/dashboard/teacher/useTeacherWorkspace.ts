'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { TeacherTraining } from '../components/TeacherDashboardView';
import { TeacherActivity } from '../components/records/ActivityPanel';
import { EvaluationRecord } from '../components/records/EvaluationPanel';
import { ProgramPlan } from '../components/records/ProgramPlanPanel';
import {
  DASHBOARD_DATA_CHANGED_EVENT,
  readDashboardData,
  writeDashboardData,
} from '../../../lib/dashboardDataCache';
import { DashboardCategory, UserProfile } from '../types';
import type { TeachingScheduleAssignment } from '../types';
import { AttendanceRecord } from '../utils/attendance';
import {
  loadTeacherProgramPlans,
  loadTeacherResource,
  loadTeacherWorkspace,
  TeacherWorkspace,
} from './teacherWorkspaceApi';

type Resource =
  | 'attendance'
  | 'schedule'
  | 'trainings'
  | 'evaluations'
  | 'homeroom-evaluations'
  | 'activities'
  | 'awards'
  | 'professional-degrees'
  | 'program-plans';

const refreshOptions: RequestInit = { cache: 'no-store' };

// Tab бүр нээгдэхэд л татах өгөгдлүүд.
const RESOURCES_BY_CATEGORY: Partial<Record<DashboardCategory, Resource[]>> = {
  'Ирц': ['attendance'],
  'Хуваарь': ['schedule'],
  'Сургалт': ['trainings'],
  'Үнэлгээ': ['evaluations', 'schedule', 'homeroom-evaluations'],
  'Оролцоо': ['activities'],
  'Шагнал': ['awards'],
  'Зэрэг': ['professional-degrees'],
  'Хөтөлбөр': ['program-plans'],
};

function updateIfChanged<T>(setValue: (value: T | ((current: T) => T)) => void, value: T) {
  setValue((current) => JSON.stringify(current) === JSON.stringify(value) ? current : value);
}

export default function useTeacherWorkspace(activeCategory: DashboardCategory) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [trainings, setTrainings] = useState<TeacherTraining[]>([]);
  const [evaluations, setEvaluations] = useState<EvaluationRecord[]>([]);
  const [programPlans, setProgramPlans] = useState<ProgramPlan[]>([]);
  const [activities, setActivities] = useState<TeacherActivity[]>([]);
  const [awards, setAwards] = useState<TeacherWorkspace['awards']>([]);
  const [degrees, setDegrees] = useState<TeacherWorkspace['professional_degrees']>([]);
  const [homeroomEvaluations, setHomeroomEvaluations] = useState<NonNullable<TeacherWorkspace['homeroom_evaluations']>>([]);
  const [teachingSchedule, setTeachingSchedule] = useState<TeachingScheduleAssignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(0);
  const [errorMessage, setErrorMessage] = useState('');
  const hydrated = useRef(new Set<Resource>());
  const ready = !loading && !!user;
  const cacheScope = user ? `teacher:${user.user_id ?? user.email.toLowerCase()}` : '';

  useEffect(() => {
    let active = true;
    void loadTeacherWorkspace().then((result) => {
      if (!active) return;
      if (result.clearMockToken) window.localStorage.removeItem('school-portal-mock-token');
      if (result.redirect) {
        window.location.href = result.redirect;
        return;
      }
      if (result.workspace) {
        const profile = result.workspace.profile;
        setUser({
          ...profile,
          unit: profile.unit.trim().toUpperCase(),
          teaching_classes: profile.teaching_classes ?? [],
          role: 'teacher',
        });
      }
      if (result.fallbackUser) setUser(result.fallbackUser);
      if (result.errorMessage) setErrorMessage(result.errorMessage);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, []);

  const loadResource = useCallback(async (key: Resource, forceRefresh = false) => {
    const requestOptions = forceRefresh ? refreshOptions : undefined;
    switch (key) {
      case 'attendance': {
        const data = (await loadTeacherResource<{ attendance: AttendanceRecord[] }>('attendance', requestOptions)).attendance;
        updateIfChanged(setAttendance, data);
        writeDashboardData(cacheScope, key, data);
        break;
      }
      case 'schedule': {
        const data = (await loadTeacherResource<{ teaching_schedule: TeachingScheduleAssignment[] }>('schedule', requestOptions)).teaching_schedule;
        updateIfChanged(setTeachingSchedule, data);
        writeDashboardData(cacheScope, key, data);
        break;
      }
      case 'trainings': {
        const data = (await loadTeacherResource<{ trainings: TeacherTraining[] }>('trainings', requestOptions)).trainings;
        updateIfChanged(setTrainings, data);
        writeDashboardData(cacheScope, key, data);
        break;
      }
      case 'evaluations': {
        const data = (await loadTeacherResource<{ evaluations: EvaluationRecord[] }>('evaluations', requestOptions)).evaluations;
        updateIfChanged(setEvaluations, data);
        writeDashboardData(cacheScope, key, data);
        break;
      }
      case 'homeroom-evaluations': {
        const data = (await loadTeacherResource<{ homeroom_evaluations: NonNullable<TeacherWorkspace['homeroom_evaluations']> }>('homeroom-evaluations', requestOptions)).homeroom_evaluations;
        updateIfChanged(setHomeroomEvaluations, data);
        writeDashboardData(cacheScope, key, data);
        break;
      }
      case 'activities': {
        const data = (await loadTeacherResource<{ activities: TeacherActivity[] }>('activities', requestOptions)).activities;
        updateIfChanged(setActivities, data);
        writeDashboardData(cacheScope, key, data);
        break;
      }
      case 'awards': {
        const data = (await loadTeacherResource<{ awards: TeacherWorkspace['awards'] }>('awards', requestOptions)).awards;
        updateIfChanged(setAwards, data);
        writeDashboardData(cacheScope, key, data);
        break;
      }
      case 'professional-degrees': {
        const data = (await loadTeacherResource<{ professional_degrees: TeacherWorkspace['professional_degrees'] }>('professional-degrees', requestOptions)).professional_degrees;
        updateIfChanged(setDegrees, data);
        writeDashboardData(cacheScope, key, data);
        break;
      }
      case 'program-plans': {
        const data = await loadTeacherProgramPlans(requestOptions);
        updateIfChanged(setProgramPlans, data);
        writeDashboardData(cacheScope, key, data);
        break;
      }
    }
  }, [cacheScope]);

  const hydrateResource = useCallback((key: Resource) => {
    switch (key) {
      case 'attendance': {
        const cached = readDashboardData<AttendanceRecord[]>(cacheScope, key);
        if (cached === null) return false;
        updateIfChanged(setAttendance, cached);
        return true;
      }
      case 'schedule': {
        const cached = readDashboardData<TeachingScheduleAssignment[]>(cacheScope, key);
        if (cached === null) return false;
        updateIfChanged(setTeachingSchedule, cached);
        return true;
      }
      case 'trainings': {
        const cached = readDashboardData<TeacherTraining[]>(cacheScope, key);
        if (cached === null) return false;
        updateIfChanged(setTrainings, cached);
        return true;
      }
      case 'evaluations': {
        const cached = readDashboardData<EvaluationRecord[]>(cacheScope, key);
        if (cached === null) return false;
        updateIfChanged(setEvaluations, cached);
        return true;
      }
      case 'homeroom-evaluations': {
        const cached = readDashboardData<NonNullable<TeacherWorkspace['homeroom_evaluations']>>(cacheScope, key);
        if (cached === null) return false;
        updateIfChanged(setHomeroomEvaluations, cached);
        return true;
      }
      case 'activities': {
        const cached = readDashboardData<TeacherActivity[]>(cacheScope, key);
        if (cached === null) return false;
        updateIfChanged(setActivities, cached);
        return true;
      }
      case 'awards': {
        const cached = readDashboardData<TeacherWorkspace['awards']>(cacheScope, key);
        if (cached === null) return false;
        updateIfChanged(setAwards, cached);
        return true;
      }
      case 'professional-degrees': {
        const cached = readDashboardData<TeacherWorkspace['professional_degrees']>(cacheScope, key);
        if (cached === null) return false;
        updateIfChanged(setDegrees, cached);
        return true;
      }
      case 'program-plans': {
        const cached = readDashboardData<ProgramPlan[]>(cacheScope, key);
        if (cached === null) return false;
        updateIfChanged(setProgramPlans, cached);
        return true;
      }
    }
  }, [cacheScope]);

  useEffect(() => {
    const invalidateHydratedResources = () => hydrated.current.clear();
    window.addEventListener(DASHBOARD_DATA_CHANGED_EVENT, invalidateHydratedResources);
    return () => window.removeEventListener(DASHBOARD_DATA_CHANGED_EVENT, invalidateHydratedResources);
  }, []);

  // Only the active tab refreshes; its cached data is rendered first.
  useEffect(() => {
    if (!ready) return;
    const resources = RESOURCES_BY_CATEGORY[activeCategory] ?? [];
    const firstLoadResources: Resource[] = [];
    resources.forEach((key) => {
      if (!hydrated.current.has(key)) {
        if (hydrateResource(key)) hydrated.current.add(key);
        firstLoadResources.push(key);
      }
    });

    let active = true;
    let refreshing = false;
    const refreshResources = async (target: Resource[], forceRefresh: boolean) => {
      if (!active || refreshing || document.visibilityState !== 'visible' || target.length === 0) return;
      refreshing = true;
      setPending((count) => count + target.length);
      try {
        const results = await Promise.allSettled(target.map((key) => loadResource(key, forceRefresh)));
        results.forEach((result, index) => {
          if (result.status === 'fulfilled') hydrated.current.add(target[index]);
        });
        const failed = results.find((result): result is PromiseRejectedResult => result.status === 'rejected');
        if (active) {
          setErrorMessage(failed
            ? failed.reason instanceof Error ? failed.reason.message : 'Мэдээлэл шинэчлэгдсэнгүй.'
            : '');
        }
      } finally {
        refreshing = false;
        setPending((count) => Math.max(0, count - target.length));
      }
    };
    const refreshActiveResources = () => {
      void refreshResources(resources, true);
    };
    void refreshResources(firstLoadResources, false);
    window.addEventListener('focus', refreshActiveResources);
    window.addEventListener(DASHBOARD_DATA_CHANGED_EVENT, refreshActiveResources);
    return () => {
      active = false;
      window.removeEventListener('focus', refreshActiveResources);
      window.removeEventListener(DASHBOARD_DATA_CHANGED_EVENT, refreshActiveResources);
    };
  }, [activeCategory, ready, hydrateResource, loadResource]);

  return {
    user, attendance, trainings, setTrainings, evaluations, setEvaluations, programPlans, setProgramPlans,
    activities, setActivities, awards, setAwards, degrees, setDegrees, homeroomEvaluations,
    teachingSchedule,
    loading, tabLoading: pending > 0, errorMessage, setErrorMessage,
  };
}