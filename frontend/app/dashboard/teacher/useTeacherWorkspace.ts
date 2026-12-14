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
import { clearMockSessionToken } from '../../../lib/authSession';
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

function resourceCacheKey(resource: Resource, month: string, weekStart: string) {
  return resource === 'attendance' ? `${resource}:${month}:${weekStart}` : resource;
}

function monthsForAttendance(month: string, weekStart: string) {
  const months = new Set([month, weekStart.slice(0, 7)]);
  const weekEnd = new Date(`${weekStart}T00:00:00Z`);
  if (!Number.isNaN(weekEnd.getTime())) {
    weekEnd.setUTCDate(weekEnd.getUTCDate() + 4);
    months.add(weekEnd.toISOString().slice(0, 7));
  }
  return months;
}

export default function useTeacherWorkspace(
  activeCategory: DashboardCategory,
  attendanceMonth: string,
  attendanceWeekStart: string,
) {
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
  const hydrated = useRef(new Set<string>());
  const activeAttendanceCacheKey = useRef(resourceCacheKey('attendance', attendanceMonth, attendanceWeekStart));
  activeAttendanceCacheKey.current = resourceCacheKey('attendance', attendanceMonth, attendanceWeekStart);
  const ready = !loading && !!user;
  const cacheScope = user ? `teacher:${user.user_id ?? user.email.toLowerCase()}` : '';

  useEffect(() => {
    let active = true;
    void loadTeacherWorkspace().then((result) => {
      if (!active) return;
      if (result.clearMockToken) clearMockSessionToken();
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

  const loadResource = useCallback(async (key: Resource) => {
    const cacheResource = resourceCacheKey(key, attendanceMonth, attendanceWeekStart);
    switch (key) {
      case 'attendance': {
        const query = new URLSearchParams({
          month: `${attendanceMonth}-01`,
          week_start: attendanceWeekStart,
        });
        const data = (await loadTeacherResource<{ attendance: AttendanceRecord[] }>(`attendance?${query}`)).attendance;
        if (activeAttendanceCacheKey.current === cacheResource) updateIfChanged(setAttendance, data);
        writeDashboardData(cacheScope, cacheResource, data);
        break;
      }
      case 'schedule': {
        const data = (await loadTeacherResource<{ teaching_schedule: TeachingScheduleAssignment[] }>('schedule')).teaching_schedule;
        updateIfChanged(setTeachingSchedule, data);
        writeDashboardData(cacheScope, cacheResource, data);
        break;
      }
      case 'trainings': {
        const data = (await loadTeacherResource<{ trainings: TeacherTraining[] }>('trainings')).trainings;
        updateIfChanged(setTrainings, data);
        writeDashboardData(cacheScope, cacheResource, data);
        break;
      }
      case 'evaluations': {
        const data = (await loadTeacherResource<{ evaluations: EvaluationRecord[] }>('evaluations')).evaluations;
        updateIfChanged(setEvaluations, data);
        writeDashboardData(cacheScope, cacheResource, data);
        break;
      }
      case 'homeroom-evaluations': {
        const data = (await loadTeacherResource<{ homeroom_evaluations: NonNullable<TeacherWorkspace['homeroom_evaluations']> }>('homeroom-evaluations')).homeroom_evaluations;
        updateIfChanged(setHomeroomEvaluations, data);
        writeDashboardData(cacheScope, cacheResource, data);
        break;
      }
      case 'activities': {
        const data = (await loadTeacherResource<{ activities: TeacherActivity[] }>('activities')).activities;
        updateIfChanged(setActivities, data);
        writeDashboardData(cacheScope, cacheResource, data);
        break;
      }
      case 'awards': {
        const data = (await loadTeacherResource<{ awards: TeacherWorkspace['awards'] }>('awards')).awards;
        updateIfChanged(setAwards, data);
        writeDashboardData(cacheScope, cacheResource, data);
        break;
      }
      case 'professional-degrees': {
        const data = (await loadTeacherResource<{ professional_degrees: TeacherWorkspace['professional_degrees'] }>('professional-degrees')).professional_degrees;
        updateIfChanged(setDegrees, data);
        writeDashboardData(cacheScope, cacheResource, data);
        break;
      }
      case 'program-plans': {
        const data = await loadTeacherProgramPlans();
        updateIfChanged(setProgramPlans, data);
        writeDashboardData(cacheScope, cacheResource, data);
        break;
      }
    }
  }, [attendanceMonth, attendanceWeekStart, cacheScope]);

  const hydrateResource = useCallback((key: Resource) => {
    const cacheResource = resourceCacheKey(key, attendanceMonth, attendanceWeekStart);
    switch (key) {
      case 'attendance': {
        const cached = readDashboardData<AttendanceRecord[]>(cacheScope, cacheResource)
          ?? readDashboardData<AttendanceRecord[]>(cacheScope, key)?.filter((record) =>
            monthsForAttendance(attendanceMonth, attendanceWeekStart).has(record.date.slice(0, 7)),
          );
        if (cached === null || cached === undefined) return false;
        updateIfChanged(setAttendance, cached);
        return true;
      }
      case 'schedule': {
        const cached = readDashboardData<TeachingScheduleAssignment[]>(cacheScope, cacheResource);
        if (cached === null) return false;
        updateIfChanged(setTeachingSchedule, cached);
        return true;
      }
      case 'trainings': {
        const cached = readDashboardData<TeacherTraining[]>(cacheScope, cacheResource);
        if (cached === null) return false;
        updateIfChanged(setTrainings, cached);
        return true;
      }
      case 'evaluations': {
        const cached = readDashboardData<EvaluationRecord[]>(cacheScope, cacheResource);
        if (cached === null) return false;
        updateIfChanged(setEvaluations, cached);
        return true;
      }
      case 'homeroom-evaluations': {
        const cached = readDashboardData<NonNullable<TeacherWorkspace['homeroom_evaluations']>>(cacheScope, cacheResource);
        if (cached === null) return false;
        updateIfChanged(setHomeroomEvaluations, cached);
        return true;
      }
      case 'activities': {
        const cached = readDashboardData<TeacherActivity[]>(cacheScope, cacheResource);
        if (cached === null) return false;
        updateIfChanged(setActivities, cached);
        return true;
      }
      case 'awards': {
        const cached = readDashboardData<TeacherWorkspace['awards']>(cacheScope, cacheResource);
        if (cached === null) return false;
        updateIfChanged(setAwards, cached);
        return true;
      }
      case 'professional-degrees': {
        const cached = readDashboardData<TeacherWorkspace['professional_degrees']>(cacheScope, cacheResource);
        if (cached === null) return false;
        updateIfChanged(setDegrees, cached);
        return true;
      }
      case 'program-plans': {
        const cached = readDashboardData<ProgramPlan[]>(cacheScope, cacheResource);
        if (cached === null) return false;
        updateIfChanged(setProgramPlans, cached);
        return true;
      }
    }
  }, [attendanceMonth, attendanceWeekStart, cacheScope]);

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
      const cacheResource = resourceCacheKey(key, attendanceMonth, attendanceWeekStart);
      if (!hydrated.current.has(cacheResource)) {
        if (hydrateResource(key)) hydrated.current.add(cacheResource);
        firstLoadResources.push(key);
      }
    });

    let active = true;
    let refreshing = false;
    const refreshResources = async (target: Resource[]) => {
      if (!active || refreshing || document.visibilityState !== 'visible' || target.length === 0) return;
      refreshing = true;
      setPending((count) => count + target.length);
      try {
        const results = await Promise.allSettled(target.map((key) => loadResource(key)));
        results.forEach((result, index) => {
          if (result.status === 'fulfilled') {
            hydrated.current.add(resourceCacheKey(target[index], attendanceMonth, attendanceWeekStart));
          }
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
      void refreshResources(resources);
    };
    void refreshResources(firstLoadResources);
    window.addEventListener(DASHBOARD_DATA_CHANGED_EVENT, refreshActiveResources);
    return () => {
      active = false;
      window.removeEventListener(DASHBOARD_DATA_CHANGED_EVENT, refreshActiveResources);
    };
  }, [activeCategory, attendanceMonth, attendanceWeekStart, ready, hydrateResource, loadResource]);

  return {
    user, attendance, trainings, setTrainings, evaluations, setEvaluations, programPlans, setProgramPlans,
    activities, setActivities, awards, setAwards, degrees, setDegrees, homeroomEvaluations,
    teachingSchedule,
    loading, tabLoading: pending > 0, errorMessage, setErrorMessage,
  };
}