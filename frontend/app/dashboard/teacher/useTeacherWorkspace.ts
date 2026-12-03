'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { TeacherTraining } from '../components/TeacherDashboardView';
import { TeacherActivity } from '../components/records/ActivityPanel';
import { EvaluationRecord } from '../components/records/EvaluationPanel';
import { ProgramPlan } from '../components/records/ProgramPlanPanel';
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
  | 'professional-degrees';

// Tab бүр нээгдэхэд л татах өгөгдлүүд.
const RESOURCES_BY_CATEGORY: Partial<Record<DashboardCategory, Resource[]>> = {
  'Ирц': ['attendance'],
  'Хуваарь': ['schedule'],
  'Сургалт': ['trainings'],
  'Үнэлгээ': ['evaluations', 'schedule', 'homeroom-evaluations'],
  'Оролцоо': ['activities'],
  'Шагнал': ['awards'],
  'Зэрэг': ['professional-degrees'],
};

const ACTIVE_PLAN_REFRESH_MS = 30_000;
const IDLE_PLAN_REFRESH_MS = 120_000;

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
  const requested = useRef(new Set<string>());
  const ready = !loading && !!user;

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

  // Нэг түлхүүрийг нэг л удаа татна. Алдаа гарвал дахин оролдох боломжтой.
  const ensure = useCallback((key: string, load: () => Promise<void>) => {
    if (requested.current.has(key)) return;
    requested.current.add(key);
    setPending((count) => count + 1);
    load()
      .catch((error: unknown) => {
        requested.current.delete(key);
        setErrorMessage(error instanceof Error ? error.message : 'Мэдээлэл уншигдсангүй.');
      })
      .finally(() => setPending((count) => count - 1));
  }, []);

  const loadResource = useCallback(async (key: Resource) => {
    switch (key) {
      case 'attendance':
        setAttendance((await loadTeacherResource<{ attendance: AttendanceRecord[] }>('attendance')).attendance);
        break;
      case 'schedule':
        setTeachingSchedule((await loadTeacherResource<{ teaching_schedule: TeachingScheduleAssignment[] }>('schedule')).teaching_schedule);
        break;
      case 'trainings':
        setTrainings((await loadTeacherResource<{ trainings: TeacherTraining[] }>('trainings')).trainings);
        break;
      case 'evaluations':
        setEvaluations((await loadTeacherResource<{ evaluations: EvaluationRecord[] }>('evaluations')).evaluations);
        break;
      case 'homeroom-evaluations':
        setHomeroomEvaluations((await loadTeacherResource<{ homeroom_evaluations: NonNullable<TeacherWorkspace['homeroom_evaluations']> }>('homeroom-evaluations')).homeroom_evaluations);
        break;
      case 'activities':
        setActivities((await loadTeacherResource<{ activities: TeacherActivity[] }>('activities')).activities);
        break;
      case 'awards':
        setAwards((await loadTeacherResource<{ awards: TeacherWorkspace['awards'] }>('awards')).awards);
        break;
      case 'professional-degrees':
        setDegrees((await loadTeacherResource<{ professional_degrees: TeacherWorkspace['professional_degrees'] }>('professional-degrees')).professional_degrees);
        break;
    }
  }, []);

  // Хөтөлбөрийн төлөв (буцаасан мэдэгдлийн badge-д хэрэгтэй) нэвтрэх үед нэг удаа.
  useEffect(() => {
    if (!ready) return;
    ensure('program-plan', async () => {
      setProgramPlans(await loadTeacherProgramPlans());
    });
  }, [ready, ensure]);

  // Идэвхтэй tab-ын өгөгдлийг л татна.
  useEffect(() => {
    if (!ready) return;
    (RESOURCES_BY_CATEGORY[activeCategory] ?? []).forEach((key) => {
      ensure(key, () => loadResource(key));
    });
  }, [activeCategory, ready, ensure, loadResource]);

  // Хөтөлбөрийн төлөв: Хөтөлбөр tab дээр 30 сек, бусад үед 120 сек, tab нуугдсан үед зогсоно.
  useEffect(() => {
    if (!ready) return;
    let active = true;
    let refreshing = false;
    const refreshProgramPlan = async () => {
      if (refreshing || document.visibilityState !== 'visible') return;
      refreshing = true;
      try {
        const latestPlans = await loadTeacherProgramPlans();
        if (active) setProgramPlans((current) =>
          JSON.stringify(current) === JSON.stringify(latestPlans) ? current : latestPlans,
        );
      } catch (error) {
        if (active) setErrorMessage(error instanceof Error ? error.message : 'Хөтөлбөрийн төлөв шинэчлэгдсэнгүй.');
      } finally {
        refreshing = false;
      }
    };
    const delay = activeCategory === 'Хөтөлбөр' ? ACTIVE_PLAN_REFRESH_MS : IDLE_PLAN_REFRESH_MS;
    const interval = window.setInterval(() => { void refreshProgramPlan(); }, delay);
    window.addEventListener('focus', refreshProgramPlan);
    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener('focus', refreshProgramPlan);
    };
  }, [ready, activeCategory]);

  return {
    user, attendance, trainings, setTrainings, evaluations, setEvaluations, programPlans, setProgramPlans,
    activities, setActivities, awards, setAwards, degrees, setDegrees, homeroomEvaluations,
    teachingSchedule,
    loading, tabLoading: pending > 0, errorMessage, setErrorMessage,
  };
}