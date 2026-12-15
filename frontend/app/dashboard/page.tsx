'use client';

import { useEffect, useState } from 'react';
import { backendBaseUrl, fetchWithAuth } from '../../lib/backendApi';
import { supabase } from '../../lib/supabaseClient';
import AdminDashboardView from './components/AdminDashboardView';
import { AttendanceStatus, DashboardCategory, ReportGradeBand, Teacher, UserProfile } from './types';
import { useTeachers } from './hooks/useTeachers';
import { useNotifications } from './hooks/useNotifications';
import { reviewPlanNotificationId } from './hooks/notificationData';
import { schoolMonth, schoolToday, schoolWeekStart } from '../../lib/schoolDate';
import useDashboardDataSync from '../../lib/useDashboardDataSync';

const apiUrl = backendBaseUrl;

export default function DashboardPage() {
  useDashboardDataSync();
  const [activeCategory, setActiveCategory] = useState<DashboardCategory>(() => {
    if (typeof window === 'undefined') return 'Ирц';
    const category = new URLSearchParams(window.location.search).get('category') ?? window.sessionStorage.getItem('dashboard-active-category');
    const validCategories: DashboardCategory[] = [
      'Ирц', 'Сургалт', 'Үнэлгээ', 'Хөтөлбөр', 'Суралцахуйн зорилт',
      'Оролцоо', 'Судалгаа', 'Мэдээлэл', 'Шагнал', 'Зэрэг', 'Хянах',
      'Зар', 'Чат', 'Хуваарь', 'Data ашиглалт',
    ];
    return validCategories.includes(category as DashboardCategory) ? category as DashboardCategory : 'Ирц';
  });
  const [activeUnit, setActiveUnit] = useState<'НИЙТ' | 'БАЗАН' | 'БУЗАН' | 'НУЗАН'>('НИЙТ');
  const [selectedMonth, setSelectedMonth] = useState(schoolMonth);
  const [selectedWeekStart, setSelectedWeekStart] = useState(() => schoolWeekStart());
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState('');
  const [user, setUser] = useState<UserProfile | null>(null);
  const [selectedTeacher, setSelectedTeacher] = useState<Teacher | null>(null);
  const [reportGradeBand, setReportGradeBand] = useState<ReportGradeBand>('all');
  const [reportSubject, setReportSubject] = useState('');
  const { teachers, setTeachers, displayTeachers, errorMessage: teacherLoadError } = useTeachers(
    activeUnit,
    !loading && !!user && (activeCategory === 'Ирц' || activeCategory === 'Сургалт'),
    activeCategory === 'Сургалт',
    user
      ? `${user.role}:${user.email.toLowerCase()}:${user.manager_unit ?? ''}:${[...(user.manager_bands ?? [])].sort().join(',')}`
      : '',
    activeCategory === 'Ирц' ? selectedMonth : '',
    activeCategory === 'Ирц' ? selectedWeekStart.slice(0, 7) : '',
  );
  const { counts: notificationCounts, unreadItems, errorMessage: notificationError, markItemRead } = useNotifications(
    user?.role ?? 'admin',
    !loading && !!user,
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.sessionStorage.setItem('dashboard-active-category', activeCategory);
    const url = new URL(window.location.href);
    if (url.searchParams.get('category') !== activeCategory) {
      url.searchParams.set('category', activeCategory);
      window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
    }
  }, [activeCategory]);

  useEffect(() => {
    const checkAuth = async () => {
      try {
        const { data: { session }, error } = await supabase.auth.getSession();
        if (error) throw error;
        const authUser = session?.user;
        if (!authUser) {
          window.location.href = '/';
          return;
        }
        const role = authUser.app_metadata?.role;
        if (role !== 'admin' && role !== 'manager' && authUser.email?.toLowerCase() !== 'admin@moes.edu.mn') {
          window.location.href = '/dashboard/teacher';
          return;
        }
        setUser({
          last_name: authUser.user_metadata?.last_name ?? 'Системийн',
          first_name: authUser.user_metadata?.first_name ?? 'Админ',
          email: authUser.email ?? '',
          unit: authUser.user_metadata?.unit ?? 'Захиргаа',
          subject: authUser.user_metadata?.subject ?? 'Администратор',
          role: role === 'manager' ? 'manager' : 'admin',
          manager_bands: Array.isArray(authUser.app_metadata?.manager_bands)
            ? authUser.app_metadata.manager_bands.filter((band): band is 'primary' | 'middle' | 'high' =>
              band === 'primary' || band === 'middle' || band === 'high')
            : undefined,
          manager_unit: authUser.app_metadata?.manager_unit === 'БУЗАН' || authUser.app_metadata?.manager_unit === 'НУЗАН'
            ? authUser.app_metadata.manager_unit
            : undefined,
        });
      } catch {
        setAuthError('Нэвтрэх эрхийг шалгаж чадсангүй. Дахин ачаална уу.');
      } finally {
        setLoading(false);
      }
    };
    void checkAuth();
  }, []);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    window.location.href = '/';
  };

  const handleAttendanceChange = async (id: number, date: string, status: AttendanceStatus) => {
    const teacher = teachers.find((item) => item.id === id);
    if (!teacher?.auth_id) return;
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;
    try {
      const response = await fetchWithAuth(`${apiUrl}/api/teachers/${teacher.auth_id}/attendance`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ date, status }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.detail ?? 'Ирц хадгалагдсангүй.');
      setTeachers((current) => current.map((item) => {
        if (item.id !== id) return item;
        const dailyRecords = (item.daily_records ?? []).filter((record) => record.date !== date);
        dailyRecords.push({ date, status });
        dailyRecords.sort((left, right) => left.date.localeCompare(right.date));
        return {
          ...item,
          attendance: date === schoolToday() ? status : item.attendance,
          daily_records: dailyRecords,
        };
      }));
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Ирц хадгалагдсангүй.');
    }
  };

  if (loading) return <div className="xstyle-eda055ace4">Ачаалж байна...</div>;
  if (authError) return <div role="alert" className="xstyle-2d0da22978">{authError}</div>;
  if (!user) return null;

  return (
    <AdminDashboardView
      user={user}
      activeCategory={activeCategory}
      setActiveCategory={setActiveCategory}
      activeUnit={activeUnit}
      setActiveUnit={setActiveUnit}
      selectedMonth={selectedMonth}
      setSelectedMonth={setSelectedMonth}
      selectedWeekStart={selectedWeekStart}
      setSelectedWeekStart={setSelectedWeekStart}
      teachers={teachers}
      displayTeachers={displayTeachers}
      onLogout={handleLogout}
      onTeacherSelect={setSelectedTeacher}
      selectedTeacher={selectedTeacher}
      onCloseTeacher={() => setSelectedTeacher(null)}
      onAttendanceChange={handleAttendanceChange}
      onTeachersAdded={(newTeachers) => setTeachers((current) => [...newTeachers, ...current])}
      onTeacherRemoved={(authId) => {
        setTeachers((current) => current.filter((teacher) => teacher.auth_id !== authId));
        setSelectedTeacher((current) => current?.auth_id === authId ? null : current);
      }}
      onTeacherUpdated={(updatedTeacher) => {
        setTeachers((current) => current.map((teacher) => teacher.auth_id === updatedTeacher.auth_id ? updatedTeacher : teacher));
        setSelectedTeacher(updatedTeacher);
      }}
      notificationCounts={notificationCounts}
      notificationError={notificationError}
      unreadNotificationKeys={unreadItems}
      teacherLoadError={teacherLoadError}
      reportGradeBand={reportGradeBand}
      setReportGradeBand={setReportGradeBand}
      reportSubject={reportSubject}
      setReportSubject={setReportSubject}
      onCategoryChange={setActiveCategory}
      onNotificationItemViewed={markItemRead}
      onReviewMaterialViewed={(userId, submittedAt) => markItemRead('Хянах', reviewPlanNotificationId(userId, submittedAt))}
    />
  );
}