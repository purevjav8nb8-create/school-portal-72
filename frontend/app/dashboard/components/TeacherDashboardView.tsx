'use client';

import AttendanceTable from './AttendanceTable';
import Header from './Header';
import QuickActions from './QuickActions';
import SideMenu from './SideMenu';
import TrainingForm from './training/TrainingForm';
import ActivityPanel, { TeacherActivity } from './records/ActivityPanel';
import { ActivityInput } from './records/ActivityForm';
import AnnouncementBoard from './records/AnnouncementBoard';
import ChatBoard from './records/ChatBoard';
import SurveyBoard from './records/SurveyBoard';
import ProfessionalProfilePanel from './records/ProfessionalProfilePanel';
import FloatingComposer from './records/FloatingComposer';
import RecordFeedCard from './records/RecordFeedCard';
import ProgramPlanPanel, { ProgramPlan } from './records/ProgramPlanPanel';
import type { CurriculumType, ProgramPlanDocument, ProgramPlanRecordType } from './records/adminReviewTypes';
import EvaluationPanel, { EvaluationRecord } from './records/EvaluationPanel';
import TeachingClassesPanel from './TeachingClassesPanel';
import TeachingSchedulePanel from './TeachingSchedulePanel';
import { DashboardCategory, Teacher, UserProfile } from '../types';
import { NotificationCounts } from '../hooks/useNotifications';
import { returnedPlanNotificationId } from '../hooks/notificationData';
import type { TeachingScheduleAssignment } from '../types';
import type { AnnouncementAttachment } from './records/attachmentTypes';

export type TeacherTraining = {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  trainingType: 'Үндсэн' | 'Төрөлжсөн' | 'Сонголтот' | 'Ажлын байран дээрх сургалт' | 'Бусад';
  certificateUrl: string;
  imageUrl?: string;
  attachments?: AnnouncementAttachment[];
  createdAt: string;
};

interface Props {
  user: UserProfile;
  teacher: Teacher;
  trainings: TeacherTraining[];
  evaluations: EvaluationRecord[];
  teachingSchedule: TeachingScheduleAssignment[];
  programPlans: ProgramPlan[];
  activities: TeacherActivity[];
  awards: { id: string; name: string; certificate_number: string; certificate_url: string; organization: string; awarded_date?: string; note: string }[];
  degrees: { id: string; name: string; certificate_number: string; certificate_url: string; status: string; issued_date?: string; note: string }[];
  homeroomEvaluations: (EvaluationRecord & { evaluator?: string; evaluator_id?: string; evaluator_email?: string })[];
  activeCategory: DashboardCategory;
  selectedMonth: string;
  setSelectedMonth: (month: string) => void;
  selectedWeekStart: string;
  setSelectedWeekStart: (date: string) => void;
  busy: boolean;
  errorMessage: string;
  successMessage: string;
  onCategoryChange: (category: DashboardCategory) => void;
  onLogout: () => void;
  onTraining: (training: Omit<TeacherTraining, 'id' | 'createdAt'>) => Promise<void>;
  onProgramPlan: (documents: ProgramPlanDocument[], recordType: ProgramPlanRecordType, curriculumType: CurriculumType | null, curriculumName: string, unitPlanId: string | null, note: string, grade: number, section: string, subject: string) => Promise<void>;
  onReplaceProgramPlan: (planId: string, documents: ProgramPlanDocument[], recordType: ProgramPlanRecordType, curriculumType: CurriculumType | null, curriculumName: string, unitPlanId: string | null, note: string, grade: number, section: string, subject: string) => Promise<void>;
  onDeleteProgramPlan: (planId: string) => Promise<void>;
  onActivity: (activity: ActivityInput) => Promise<void>;
  onEvaluation: (evaluation: Omit<EvaluationRecord, 'id' | 'createdAt'>) => Promise<void>;
  onDeleteEvaluation: (evaluationId: string) => Promise<void>;
  onProfessionalSave: (path: string, payload: object) => Promise<void>;
  notificationCounts?: NotificationCounts;
  notificationError?: string;
  unreadNotificationKeys: ReadonlySet<string>;
  onNotificationCategoryChange?: (category: DashboardCategory) => void;
  onNotificationItemViewed: (category: DashboardCategory, id: string) => void;
  onReturnedPlanViewed: () => void;
}

export default function TeacherDashboardView({
  user, teacher, trainings, evaluations, teachingSchedule, programPlans, activities, awards, degrees, homeroomEvaluations,
  activeCategory, selectedMonth, setSelectedMonth, selectedWeekStart, setSelectedWeekStart, busy, errorMessage,
  successMessage, onCategoryChange,   onLogout, onTraining, onProgramPlan, onReplaceProgramPlan, onDeleteProgramPlan, onActivity, onEvaluation, onDeleteEvaluation, onProfessionalSave,
  notificationCounts = {}, notificationError = '', unreadNotificationKeys,
  onNotificationCategoryChange, onNotificationItemViewed, onReturnedPlanViewed,
}: Props) {
  const categories: DashboardCategory[] = ['Ирц', 'Хуваарь', 'Хөтөлбөр', 'Мэдээлэл', 'Оролцоо', 'Сургалт', 'Судалгаа', 'Үнэлгээ', 'Зар', 'Чат', 'Зэрэг', 'Шагнал'];
  const handleCategoryChange = (category: DashboardCategory) => {
    (onNotificationCategoryChange ?? onCategoryChange)(category);
    if (category === 'Хөтөлбөр' && programPlans.some((plan) => plan.returned || plan.review_status === 'returned')) {
      onReturnedPlanViewed();
    }
  };
  const returnedPlanUnread = programPlans.some((plan) =>
    (plan.returned || plan.review_status === 'returned')
    && unreadNotificationKeys.has(`Хөтөлбөр:${returnedPlanNotificationId(plan.submittedAt, plan.reviewedAt)}`),
  );

  return (
    <main className={["dashboard-compact", "xstyle-10a2a63c34"].filter(Boolean).join(' ')} >
      <Header user={user} onLogout={onLogout} />
      <div className={["dashboard-grid", "xstyle-2c60ecdb63"].filter(Boolean).join(' ')} >
        <aside className="xstyle-23d736eead">
          <SideMenu activeCategory={activeCategory} setActiveCategory={handleCategoryChange} categories={categories} notificationCounts={notificationCounts} notificationError={notificationError} />
          <TeachingClassesPanel unit={teacher.unit} initialClasses={teacher.teaching_classes ?? []} />
        </aside>
        <section className="xstyle-7d7e9fddbe">
          <div className={["dashboard-content", "xstyle-d4aa1a27d5"].filter(Boolean).join(' ')} >
            {errorMessage && <p role="alert" className="xstyle-e1799de988">{errorMessage}</p>}
            {successMessage && <p role="status" className="xstyle-5a57910299">{successMessage}</p>}
            {activeCategory === 'Ирц' && (
              <>
                <AttendanceTable
                  teachers={[teacher]}
                  activeUnit={teacher.unit}
                  selectedMonth={selectedMonth}
                  setSelectedMonth={setSelectedMonth}
                  selectedWeekStart={selectedWeekStart}
                  setSelectedWeekStart={setSelectedWeekStart}
                  onSelectTeacher={() => undefined}
                  onAttendanceChange={() => undefined}
                  readOnly
                />
              </>
            )}
            {activeCategory === 'Хуваарь' && <TeachingSchedulePanel teachingSchedule={teachingSchedule} />}
            {activeCategory === 'Сургалт' && (
              <section>
                <h2 className="xstyle-0a3bd04ed3">Миний сургалт</h2>
                <TrainingForm onAddTraining={async (training) => { await onTraining(training); }} />
                {trainings.length === 0
                  ? <p>Сургалт бүртгэгдээгүй байна.</p>
                  : <div className="xstyle-527b1a1e27">{[...trainings]
                    .sort((left, right) => right.endDate.localeCompare(left.endDate) || right.startDate.localeCompare(left.startDate) || right.createdAt.localeCompare(left.createdAt))
                    .map((item) => <RecordFeedCard
                      key={item.id}
                      label="Сургалт"
                      title={item.name}
                      description={`${item.trainingType} · ${item.startDate} – ${item.endDate}`}
                      date={item.createdAt}
                      author={`${user.last_name} ${user.first_name}`}
                      imageUrl={item.imageUrl}
                      attachments={[
                        { name: 'Сертификат', url: item.certificateUrl, file_type: item.certificateUrl.toLowerCase().includes('.pdf') ? 'document' : 'image' },
                        ...(item.imageUrl ? [{ name: 'Сургалтын зураг', url: item.imageUrl, file_type: 'image' as const }] : []),
                        ...(item.attachments ?? []),
                      ]}
                    />)}
                  </div>}
              </section>
            )}
            {activeCategory === 'Үнэлгээ' && (
              <EvaluationPanel unit={user.unit} subjects={user.subjects ?? (user.subject ? [user.subject] : [])} teachingSchedule={teachingSchedule} homeroomClasses={user.teaching_classes ?? []} evaluations={evaluations} sharedEvaluations={homeroomEvaluations} onSubmit={onEvaluation} onDelete={onDeleteEvaluation} />
            )}
            {activeCategory === 'Хөтөлбөр' && <ProgramPlanPanel
              programPlans={programPlans}
              unit={user.unit}
              subjects={user.subjects ?? (user.subject ? [user.subject] : [])}
              onSubmit={onProgramPlan}
              onReplace={onReplaceProgramPlan}
              onDelete={onDeleteProgramPlan}
              busy={busy}
              notificationUnread={returnedPlanUnread}
            />}
            {activeCategory === 'Оролцоо' && <ActivityPanel unit={user.unit} subjects={user.subjects ?? (user.subject ? [user.subject] : [])} activities={activities} author={`${user.last_name} ${user.first_name}`.trim() || user.email} onSubmit={onActivity} />}
            {activeCategory === 'Судалгаа' && <SurveyBoard />}
            {activeCategory === 'Чат' && <ChatBoard
              canSendBroadcast
              allowedUnits={[teacher.unit]}
              showUnreadCount
              onConversationViewed={(ids) => ids.forEach((id) => onNotificationItemViewed('Чат', id))}
            />}
            {activeCategory === 'Мэдээлэл' && <AnnouncementBoard
              boardType="Мэдээлэл"
              unreadNotificationKeys={unreadNotificationKeys}
              onAnnouncementViewed={(id) => onNotificationItemViewed('Мэдээлэл', id)}
            />}
            {activeCategory === 'Зар' && <AnnouncementBoard
              boardType="Зар"
              unreadNotificationKeys={unreadNotificationKeys}
              onAnnouncementViewed={(id) => onNotificationItemViewed('Зар', id)}
            />}
            {activeCategory === 'Шагнал' && <FloatingComposer title="Шагнал бүртгэх" label="Шагнал бүртгэх">{() => <ProfessionalProfilePanel mode="award" awards={awards} degrees={degrees} onSave={onProfessionalSave} />}</FloatingComposer>}
            {activeCategory === 'Зэрэг' && <FloatingComposer title="Мэргэжлийн зэрэг" label="Мэргэжлийн зэрэг">{() => <ProfessionalProfilePanel mode="degree" awards={awards} degrees={degrees} onSave={onProfessionalSave} />}</FloatingComposer>}
            {busy && <p role="status">Хадгалж байна...</p>}
          </div>
        </section>
        <QuickActions unit={teacher.unit} category={activeCategory} month={selectedMonth} showReports={false} enableCredentialCopy accountEmail={user.email} />
      </div>
    </main>
  );
}
