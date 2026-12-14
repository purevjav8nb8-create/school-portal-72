import { backendBaseUrl, fetchWithAuth } from '../../../lib/backendApi';
import { clearMockSessionToken, getMockSessionToken } from '../../../lib/authSession';
import { supabase } from '../../../lib/supabaseClient';
import type { Session } from '@supabase/supabase-js';
import { TeacherTraining } from '../components/TeacherDashboardView';
import { TeacherActivity } from '../components/records/ActivityPanel';
import { EvaluationRecord } from '../components/records/EvaluationPanel';
import { ProgramPlan } from '../components/records/ProgramPlanPanel';
import { TeachingScheduleAssignment, UserProfile } from '../types';
import { AttendanceRecord } from '../utils/attendance';

export type TeacherWorkspace = {
  profile: UserProfile;
  teaching_classes?: NonNullable<UserProfile['teaching_classes']>;
  teaching_schedule?: TeachingScheduleAssignment[];
  attendance: AttendanceRecord[];
  trainings: TeacherTraining[];
  evaluations: EvaluationRecord[];
  program_plans: ProgramPlan[];
  activities: TeacherActivity[];
  awards: { id: string; name: string; certificate_number: string; certificate_url: string; organization: string; awarded_date?: string; note: string }[];
  professional_degrees: { id: string; name: string; certificate_number: string; certificate_url: string; status: string; issued_date?: string; note: string }[];
  homeroom_evaluations?: (EvaluationRecord & { evaluator?: string; evaluator_id?: string; evaluator_email?: string })[];
};

export type TeacherProfileResponse = { profile: UserProfile };

type LoadResult = {
  workspace?: TeacherProfileResponse;
  fallbackUser?: UserProfile;
  errorMessage?: string;
  redirect?: '/' | '/dashboard/admin';
  clearMockToken?: boolean;
};

async function readJson<T>(response: Response): Promise<T> {
  let result: unknown;
  try {
    result = await response.json();
  } catch {
    throw new Error(`Серверийн хариу буруу байна (${response.status}).`);
  }
  if (!response.ok) {
    const detail = typeof result === 'object' && result !== null && 'detail' in result
      ? String((result as { detail: unknown }).detail)
      : 'Мэдээлэл уншигдсангүй.';
    throw new Error(detail);
  }
  return result as T;
}

/** Нэвтрэх үед зөвхөн профайлыг татна. Бусад өгөгдлийг tab бүр өөрөө loadTeacherResource-оор татна. */
export async function loadTeacherWorkspace(): Promise<LoadResult> {
  const mockToken = getMockSessionToken();
  let session: Session | null = null;
  try {
    const result = await supabase.auth.getSession();
    if (result.error) throw result.error;
    session = result.data.session;
  } catch (error) {
    if (!mockToken) {
      return {
        errorMessage: error instanceof Error
          ? error.message
          : 'Нэвтрэх эрхийг шалгаж чадсангүй.',
      };
    }
  }
  const authUser = session?.user ?? null;
  if (!authUser && !mockToken) return { redirect: '/' };
  if (mockToken && !authUser) {
    try {
      const response = await fetchWithAuth(`${backendBaseUrl}/api/teachers/me/profile`);
      const workspace = await readJson<TeacherProfileResponse>(response);
      return { workspace };
    } catch {
      return { redirect: '/', clearMockToken: true };
    }
  }

  if (authUser && mockToken) clearMockSessionToken();
  if (authUser?.app_metadata?.role === 'admin' || authUser?.app_metadata?.role === 'manager' || authUser?.email?.toLowerCase() === 'admin@moes.edu.mn') {
    return { redirect: '/dashboard/admin' };
  }
  if (!session) return { redirect: '/' };

  try {
    const response = await fetchWithAuth(`${backendBaseUrl}/api/teachers/me/profile`);
    const workspace = await readJson<TeacherProfileResponse>(response);
    return { workspace };
  } catch (error) {
    const metadata = authUser!.user_metadata ?? {};
    return {
      fallbackUser: {
        last_name: metadata.last_name ?? metadata.family_name ?? '',
        first_name: metadata.first_name ?? metadata.given_name ?? authUser!.email?.split('@')[0] ?? 'Багш',
        email: authUser!.email ?? '',
        unit: String(metadata.unit ?? 'Нэгж бүртгэгдээгүй').trim().toUpperCase(),
        subject: metadata.subject ?? 'Мэргэжил бүртгэгдээгүй',
        subjects: metadata.subjects ?? (metadata.subject ? [metadata.subject] : []),
        role: 'teacher',
      },
      errorMessage: error instanceof TypeError
        ? 'Сервертэй холбогдож чадсангүй. Backend API-г асаана уу.'
        : error instanceof Error ? error.message : 'Мэдээлэл уншигдсангүй.',
    };
  }
}

/** /api/teachers/me/<path> endpoint-оос нэг төрлийн өгөгдөл татна. */
export async function loadTeacherResource<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetchWithAuth(`${backendBaseUrl}/api/teachers/me/${path}`, init);
  return readJson<T>(response);
}

export async function loadTeacherProgramPlans(init?: RequestInit): Promise<ProgramPlan[]> {
  const result = await loadTeacherResource<{ program_plans?: ProgramPlan[] }>('program-plans', init);
  return result.program_plans ?? [];
}