export interface UserProfile {
  user_id?: string;
  last_name: string;
  first_name: string;
  email: string;
  unit: string;
  subject: string;
  subjects?: string[];
  teaching_classes?: Array<{ grade: number; section: string; weekly_hours: number; homeroom?: boolean }>;
  role: 'admin' | 'manager' | 'teacher';
  manager_bands?: Array<'primary' | 'middle' | 'high'>;
  manager_unit?: 'БУЗАН' | 'НУЗАН';
  weekly_teaching_hours?: number;
  scheduled_hours?: number;
  substitute_hours?: number;
  actual_hours?: number;
  norm_hours?: number;
  overtime_hours?: number;
}

export interface TeachingScheduleAssignment {
  academic_year: string;
  academic_year_start_date?: string;
  start_date: string;
  end_date: string;
  grade: number;
  section: string;
  subject: string;
  weekday?: number;
  week_type?: 'all' | 'even' | 'odd';
  lesson_number?: number;
}

export interface DailyAttendance {
  day: number; // 1-31
  status: 'Ирсэн' | 'Хоцорсон' | 'Чөлөөтэй' | 'Өвчтэй' | 'Тасалсан' | 'Амралтын өдөр';
}

export type AttendanceStatus = 'Ирсэн' | 'Хоцорсон' | 'Чөлөөтэй' | 'Өвчтэй' | 'Тасалсан';
export type TeacherAttendanceStatus = AttendanceStatus | 'Бүртгэгдээгүй';

export interface Teacher {
  id: number;
  auth_id?: string;
  role?: 'admin' | 'manager' | 'teacher';
  last_name: string;
  first_name: string;
  email: string;
  unit: 'БАЗАН' | 'БУЗАН' | 'НУЗАН';
  subject: string;
  attendance: TeacherAttendanceStatus;
  monthly_attendance_rate: number;
  training_status: 'Хамрагдсан' | 'Хамрагдаж байгаа' | 'Хамрагдаагүй';
  rating: number;
  monthly_login_count: number;
  teaching_classes?: Array<{ grade: number; section: string; weekly_hours: number; homeroom?: boolean }>;
  weekly_teaching_hours?: number;
  overtime_hours?: number;
  scheduled_hours?: number;
  substitute_hours?: number;
  norm_hours?: number;
  daily_records?: Array<{ date: string; status: DailyAttendance['status'] }>;
  training_records?: Array<{
    id: string;
    name: string;
    startDate: string;
    endDate: string;
    trainingType?: 'Үндсэн' | 'Төрөлжсөн' | 'Сонголтот' | 'Ажлын байран дээрх сургалт' | 'Бусад';
    certificateUrl: string;
    imageUrl?: string | null;
  }>;
  evaluation_records?: Array<{ grade: number; subject?: string }>;
}

export type DashboardCategory = 'Ирц' | 'Сургалт' | 'Үнэлгээ' | 'Хөтөлбөр' | 'Суралцахуйн зорилт' | 'Оролцоо' | 'Судалгаа' | 'Мэдээлэл' | 'Шагнал' | 'Зэрэг' | 'Хянах' | 'Зар' | 'Чат' | 'Хуваарь' | 'Data ашиглалт';

export type ReportGradeBand = 'all' | 'primary' | 'middle' | 'high';