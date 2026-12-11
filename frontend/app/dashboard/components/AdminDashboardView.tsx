'use client';

import AttendanceTable from './AttendanceTable';
import AdminTeacherTools from './AdminTeacherTools';
import Header from './Header';
import QuickActions from './QuickActions';
import SideMenu from './SideMenu';
import UnitTabs from './UnitTabs';
import AdminReviewPanel from './records/AdminReviewPanel';
import LearningObjectivesPanel from './records/LearningObjectivesPanel';
import AdminActivityPanel from './records/AdminActivityPanel';
import AnnouncementBoard from './records/AnnouncementBoard';
import ChatBoard from './records/ChatBoard';
import SurveyBoard from './records/SurveyBoard';
import TeacherDetailModal from './TeacherDetailModal';
import AdminTrainingPanel from './AdminTrainingPanel';
import DataUsagePanel from './DataUsagePanel';
import AcademicSchedulePanel from './AcademicSchedulePanel';
import { managerDashboardScope } from './adminDashboardScope';
import type { AdminDashboardViewProps } from './AdminDashboardView.types';
import type { DashboardCategory } from '../types';

export default function AdminDashboardView({
  user,
  activeCategory,
  setActiveCategory,
  activeUnit,
  setActiveUnit,
  selectedMonth,
  setSelectedMonth,
  selectedWeekStart,
  setSelectedWeekStart,
  teachers,
  displayTeachers,
  onLogout,
  onTeacherSelect,
  onAttendanceChange,
  onTeachersAdded,
  onTeacherRemoved,
  selectedTeacher,
  onCloseTeacher,
  onTeacherUpdated,
  notificationCounts = {},
  notificationError = '',
  unreadNotificationKeys,
  onNotificationItemViewed,
  onReviewMaterialViewed,
  teacherLoadError = '',
  onCategoryChange,
  reportGradeBand,
  setReportGradeBand,
  reportSubject,
  setReportSubject,
}: AdminDashboardViewProps) {
  const {
    allowedUnits: managerAllowedUnits,
    objectiveGrades: managerObjectiveGrades,
    evaluationBands: managerEvaluationBands,
    canManageObjectives: managerCanManageObjectives,
  } = managerDashboardScope(user);
  const managerCategories: DashboardCategory[] = [
    'Ирц',
    'Хуваарь',
    'Хянах',
    ...(managerCanManageObjectives ? ['Суралцахуйн зорилт' as const] : []),
    ...(managerAllowedUnits.length > 0 ? ['Үнэлгээ' as const] : []),
    'Мэдээлэл',
    ...(managerAllowedUnits.length > 0 ? ['Оролцоо' as const, 'Сургалт' as const] : []),
    'Судалгаа',
    'Зар',
    'Чат',
  ];
  const adminCategories: DashboardCategory[] = [
    'Ирц',
    'Хуваарь',
    'Хянах',
    'Суралцахуйн зорилт',
    'Үнэлгээ',
    'Мэдээлэл',
    'Оролцоо',
    'Сургалт',
    'Судалгаа',
    'Зар',
    'Чат',
  ];
  const activeTeachers = teachers.filter((teacher) => teacher.attendance !== 'Тасалсан').length;
  const attendanceUnit = user.role === 'manager'
    ? managerAllowedUnits.length === 1 ? managerAllowedUnits[0] : 'Хариуцсан нэгжүүд'
    : activeUnit;
  const unitStats = {
    bazanTotal: teachers.filter((teacher) => teacher.unit === 'БАЗАН').length,
    bazanActive: teachers.filter((teacher) => teacher.unit === 'БАЗАН' && teacher.attendance !== 'Тасалсан').length,
    buzanTotal: teachers.filter((teacher) => teacher.unit === 'БУЗАН').length,
    buzanActive: teachers.filter((teacher) => teacher.unit === 'БУЗАН' && teacher.attendance !== 'Тасалсан').length,
    nuzanTotal: teachers.filter((teacher) => teacher.unit === 'НУЗАН').length,
    nuzanActive: teachers.filter((teacher) => teacher.unit === 'НУЗАН' && teacher.attendance !== 'Тасалсан').length,
  };

  return (
    <main className={["dashboard-compact", "xstyle-10a2a63c34"].filter(Boolean).join(' ')} >
      <Header user={user} onLogout={onLogout} />
      <div className={["dashboard-grid", "xstyle-aec1dd0bd5"].filter(Boolean).join(' ')} >
        <aside className="xstyle-4687a50d31">
          <div className="xstyle-5be309eca7">
            <SideMenu
              activeCategory={activeCategory}
              setActiveCategory={onCategoryChange ?? setActiveCategory}
              notificationCounts={notificationCounts}
              notificationError={notificationError}
              categories={user.role === 'manager' ? managerCategories : adminCategories}
            />
            <AdminTeacherTools
              teachers={teachers}
              onTeachersAdded={onTeachersAdded}
              onTeacherRemoved={onTeacherRemoved}
              canManagePasswords
              canManageTeacherAccounts
              canCreateManagers={user.role === 'admin'}
              allowedTeacherUnits={user.role === 'manager' ? [...managerAllowedUnits] : ['БАЗАН', 'БУЗАН', 'НУЗАН']}
            />
          </div>
          {(user.role === 'admin' || user.role === 'manager') && <button
            type="button"
            onClick={() => (onCategoryChange ?? setActiveCategory)('Data ашиглалт')}
            className="xstyle-e5c2479092 dashboard-data-usage-button" style={{ "background": (activeCategory === 'Data ашиглалт' ? 'var(--school-accent-active)' : 'var(--school-accent)') }}
          >
            Дата ашиглалт
          </button>}
        </aside>
        <section className="xstyle-7d7e9fddbe">
          {user.role === 'manager'
            && managerCanManageObjectives
            && !user.manager_unit
            && <p role="alert" className="xstyle-e1799de988">Хариуцах ЗАН тохируулаагүй байна. Админаас БУЗАН эсвэл НУЗАН-ы аль нэгийг сонгуулна уу.</p>}
          {teacherLoadError && <p role="alert" className="xstyle-2bd9f001e3">{teacherLoadError}</p>}
          {activeCategory === 'Ирц' && <UnitTabs
              activeUnit={activeUnit}
              setActiveUnit={setActiveUnit}
              allowedUnits={user.role === 'manager'
                ? ['НИЙТ', ...managerAllowedUnits]
                : ['НИЙТ', 'БАЗАН', 'БУЗАН', 'НУЗАН']}
              totalTeachers={teachers.length}
              activeTeachers={activeTeachers}
              {...unitStats}
            />}
          <div className={["dashboard-content", "xstyle-59bcec0bb7"].filter(Boolean).join(' ')} >
            {activeCategory === 'Ирц' && (
              <AttendanceTable
                teachers={user.role === 'manager' ? teachers : displayTeachers}
                activeUnit={attendanceUnit}
                selectedMonth={selectedMonth}
                setSelectedMonth={setSelectedMonth}
                selectedWeekStart={selectedWeekStart}
                setSelectedWeekStart={setSelectedWeekStart}
                onSelectTeacher={onTeacherSelect}
                onAttendanceChange={onAttendanceChange}
                canManagePublicHolidays
              />
            )}
            {activeCategory === 'Сургалт' && <AdminTrainingPanel
              teachers={teachers}
              unreadNotificationKeys={unreadNotificationKeys}
              onTrainingViewed={(id) => onNotificationItemViewed('Сургалт', id)}
            />}
            {activeCategory === 'Хуваарь' && <AcademicSchedulePanel />}
            {activeCategory === 'Үнэлгээ' && <AdminReviewPanel
              summaryOnly
              selectedBand={reportGradeBand}
              allowedEvaluationBands={user.role === 'manager' ? managerEvaluationBands : undefined}
              setSelectedBand={setReportGradeBand}
              selectedSubject={reportSubject}
              setSelectedSubject={setReportSubject}
              unreadNotificationKeys={unreadNotificationKeys}
              onEvaluationViewed={(ids) => ids.forEach((id) => onNotificationItemViewed('Үнэлгээ', id))}
            />}
            {activeCategory === 'Хянах' && <AdminReviewPanel
              isPrimaryAdmin={user.role === 'admin'}
              isManager={user.role === 'manager'}
              allowDelete={user.role === 'admin' || user.role === 'manager'}
              selectedBand={reportGradeBand}
              setSelectedBand={setReportGradeBand}
              selectedSubject={reportSubject}
              setSelectedSubject={setReportSubject}
              unreadNotificationKeys={unreadNotificationKeys}
              onPlanViewed={onReviewMaterialViewed}
            />}
            {activeCategory === 'Суралцахуйн зорилт' && <LearningObjectivesPanel
              allowedGrades={user.role === 'manager' ? managerObjectiveGrades : undefined}
            />}
            {activeCategory === 'Судалгаа' && <SurveyBoard
              allowedUnits={user.role === 'manager' ? managerAllowedUnits : undefined}
              unreadNotificationKeys={unreadNotificationKeys}
              onSurveyViewed={(id) => onNotificationItemViewed('Судалгаа', id)}
            />}
            {activeCategory === 'Чат' && <ChatBoard
              canSendBroadcast
              allowedUnits={user.role === 'manager' ? managerAllowedUnits : undefined}
              showUnreadCount={user.role === 'manager'}
              onConversationViewed={(ids) => ids.forEach((id) => onNotificationItemViewed('Чат', id))}
            />}
            {activeCategory === 'Мэдээлэл' && <AnnouncementBoard
              boardType="Мэдээлэл"
              unreadNotificationKeys={unreadNotificationKeys}
              onAnnouncementViewed={(id) => onNotificationItemViewed('Мэдээлэл', id)}
            />}
            {activeCategory === 'Оролцоо' && <AdminActivityPanel
              unreadNotificationKeys={unreadNotificationKeys}
              onActivityViewed={(id) => onNotificationItemViewed('Оролцоо', id)}
            />}
            {activeCategory === 'Зар' && <AnnouncementBoard
              boardType="Зар"
              allowedUnits={user.role === 'manager' ? managerAllowedUnits : undefined}
              unreadNotificationKeys={unreadNotificationKeys}
              onAnnouncementViewed={(id) => onNotificationItemViewed('Зар', id)}
            />}
            {activeCategory === 'Data ашиглалт' && <DataUsagePanel />}
          </div>
        </section>
        {(user.role === 'admin' || user.role === 'manager') && <QuickActions
          unit={activeUnit}
          category={activeCategory}
          month={selectedMonth}
          accountEmail={user.email}
          gradeBand={reportGradeBand}
          subject={reportSubject}
          showExternalLinks
          enableCredentialCopy
        />}
      </div>
      <TeacherDetailModal
        teacher={selectedTeacher}
        selectedMonth={selectedMonth}
        allowedTeacherUnits={user.role === 'manager' ? [...managerAllowedUnits] : ['БАЗАН', 'БУЗАН', 'НУЗАН']}
        onClose={onCloseTeacher}
        onTeacherUpdated={onTeacherUpdated}
      />
    </main>
  );
}
