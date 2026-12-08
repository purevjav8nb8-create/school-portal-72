import type { AttendanceStatus, DashboardCategory, ReportGradeBand, Teacher, UserProfile } from '../types';
import type { NotificationCounts } from '../hooks/useNotifications';

export interface AdminDashboardViewProps {
  user: UserProfile;
  activeCategory: DashboardCategory;
  setActiveCategory: (category: DashboardCategory) => void;
  activeUnit: 'НИЙТ' | 'БАЗАН' | 'БУЗАН' | 'НУЗАН';
  setActiveUnit: (unit: 'НИЙТ' | 'БАЗАН' | 'БУЗАН' | 'НУЗАН') => void;
  selectedMonth: string;
  setSelectedMonth: (month: string) => void;
  selectedWeekStart: string;
  setSelectedWeekStart: (date: string) => void;
  teachers: Teacher[];
  displayTeachers: Teacher[];
  onLogout: () => void;
  onTeacherSelect: (teacher: Teacher) => void;
  onAttendanceChange: (id: number, date: string, status: AttendanceStatus) => void;
  onTeachersAdded: (teachers: Teacher[]) => void;
  onTeacherRemoved: (authId: string) => void;
  selectedTeacher: Teacher | null;
  onCloseTeacher: () => void;
  onTeacherUpdated: (teacher: Teacher) => void;
  notificationCounts?: NotificationCounts;
  notificationError?: string;
  unreadNotificationKeys: ReadonlySet<string>;
  onNotificationItemViewed: (category: DashboardCategory, id: string) => void;
  onReviewMaterialViewed: (userId: string, submittedAt: string) => void;
  teacherLoadError?: string;
  onCategoryChange?: (category: DashboardCategory) => void;
  reportGradeBand: ReportGradeBand;
  setReportGradeBand: (gradeBand: ReportGradeBand) => void;
  reportSubject: string;
  setReportSubject: (subject: string) => void;
}
