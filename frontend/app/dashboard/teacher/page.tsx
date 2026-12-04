'use client';

import { useMemo, useState } from 'react';
import TeacherDashboardView from '../components/TeacherDashboardView';
import { Teacher } from '../types';
import { DashboardCategory } from '../types';
import { useNotifications } from '../hooks/useNotifications';
import { returnedPlanNotificationId } from '../hooks/notificationData';
import useTeacherWorkspace from './useTeacherWorkspace';
import useTeacherRecordActions from './useTeacherRecordActions';

export default function TeacherDashboardPage() {
  const [activeCategory, setActiveCategory] = useState<DashboardCategory>('Ирц');
  const workspace = useTeacherWorkspace(activeCategory);
  const [selectedMonth, setSelectedMonth] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  });
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const actions = useTeacherRecordActions({
    setTrainings: workspace.setTrainings,
    setActivities: workspace.setActivities,
    setEvaluations: workspace.setEvaluations,
    setProgramPlans: workspace.setProgramPlans,
    setAwards: workspace.setAwards,
    setDegrees: workspace.setDegrees,
    setBusy,
    setErrorMessage,
    setSuccessMessage,
  });
  const personalNotificationItems = useMemo(() => {
    return workspace.programPlans
      .filter((plan) => plan.returned || plan.review_status === 'returned')
      .map((plan) => ({
        id: returnedPlanNotificationId(plan.submittedAt, plan.reviewedAt),
        category: 'Хөтөлбөр' as const,
      }));
  }, [workspace.programPlans]);
  const { counts: notificationCounts, unreadItems, errorMessage: notificationError, markItemRead } = useNotifications(
    'teacher',
    activeCategory,
    personalNotificationItems,
    !workspace.loading && !!workspace.user,
  );

  if (workspace.loading) return <main className="xstyle-88e0bf24dc">Ачаалж байна...</main>;
  if (!workspace.user) return <main className="xstyle-88e0bf24dc" role="alert">{errorMessage || workspace.errorMessage || 'Багшийн мэдээлэл олдсонгүй.'}</main>;

  const user = workspace.user;
  const unit: Teacher['unit'] = ['БАЗАН', 'БУЗАН', 'НУЗАН'].includes(user.unit) ? user.unit as Teacher['unit'] : 'БАЗАН';
  const monthRecords = workspace.attendance.filter((record) => record.date.startsWith(selectedMonth));
  const latestRecord = [...workspace.attendance].sort((a, b) => b.date.localeCompare(a.date))[0];
  const weeklyTeachingHours =
    user.weekly_teaching_hours
      ?? (user.teaching_classes ?? []).reduce(
        (total, item) => total + Number(item.weekly_hours || 0),
        0,
      );
  const teacher: Teacher = {
    id: 1,
    auth_id: user.user_id,
    last_name: user.last_name,
    first_name: user.first_name,
    email: user.email,
    unit,
    subject: user.subject,
    attendance: latestRecord?.status as Teacher['attendance'] ?? 'Ирсэн',
    monthly_attendance_rate: monthRecords.length ? Math.round((monthRecords.filter((record) => record.status === 'Ирсэн').length / monthRecords.length) * 100) : 0,
    training_status: workspace.trainings.length ? 'Хамрагдсан' : 'Хамрагдаагүй',
    rating: workspace.evaluations.at(-1)?.average_score ?? 0,
    monthly_login_count: 0,
    teaching_classes: user.teaching_classes ?? [],
    weekly_teaching_hours: weeklyTeachingHours,
    scheduled_hours: user.scheduled_hours,
    substitute_hours: user.substitute_hours,
    norm_hours: user.norm_hours,
    overtime_hours: user.overtime_hours ?? Math.max(0, weeklyTeachingHours - 19),
    daily_records: workspace.attendance,
  };

  return <TeacherDashboardView
    user={user}
    teacher={teacher}
    trainings={workspace.trainings}
    evaluations={workspace.evaluations}
    teachingSchedule={workspace.teachingSchedule}
    programPlans={workspace.programPlans}
    activities={workspace.activities}
    awards={workspace.awards}
    degrees={workspace.degrees}
    homeroomEvaluations={workspace.homeroomEvaluations}
    activeCategory={activeCategory}
    selectedMonth={selectedMonth}
    setSelectedMonth={setSelectedMonth}
    busy={busy}
    errorMessage={errorMessage || workspace.errorMessage}
    successMessage={successMessage}
    onCategoryChange={setActiveCategory}
    onLogout={actions.handleLogout}
    onTraining={actions.addTraining}
    onProgramPlan={actions.submitProgramPlan}
    onDeleteProgramPlan={actions.deleteProgramPlan}
    onActivity={actions.addActivity}
    onEvaluation={actions.addEvaluation}
    onDeleteEvaluation={actions.deleteEvaluation}
    onProfessionalSave={actions.saveProfessional}
    notificationCounts={notificationCounts}
    notificationError={notificationError}
    unreadNotificationKeys={unreadItems}
    onNotificationCategoryChange={setActiveCategory}
    onNotificationItemViewed={markItemRead}
    onReturnedPlanViewed={() => {
      workspace.programPlans.forEach((plan) => {
        if (plan.returned || plan.review_status === 'returned') {
        markItemRead('Хөтөлбөр', returnedPlanNotificationId(plan.submittedAt, plan.reviewedAt));
        }
      });
    }}
  />;
}