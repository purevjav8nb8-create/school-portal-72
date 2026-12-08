import { FormEventHandler } from 'react';
import { Teacher } from '../types';
import AttendanceMonthGrid from './AttendanceMonthGrid';
import { subjectsForUnit } from './records/ClassFields';
import { OvertimeTeacher } from './schoolScheduleApi';
import styles from '../../styles/TeacherDetailModal.module.css';

export type TeacherEditForm = {
  first_name: string;
  last_name: string;
  unit: Teacher['unit'];
  subject: string;
};

interface Props {
  teacher: Teacher;
  selectedMonth: string;
  editing: boolean;
  form: TeacherEditForm | null;
  setForm: (form: TeacherEditForm) => void;
  saving: boolean;
  errorMessage: string;
  onSaveTeacher: FormEventHandler<HTMLFormElement>;
  onCancelEdit: () => void;
  records: NonNullable<Teacher['daily_records']>;
  rate: number;
  overtimeTeacher?: OvertimeTeacher;
  overtimeHours: number;
  academicYear: string;
  substituteDraft: number;
  setSubstituteDraft: (hours: number) => void;
  savingSubstitute: boolean;
  onSaveSubstitute: () => void;
  homeroomClasses: NonNullable<Teacher['teaching_classes']>;
  allowedTeacherUnits: Array<Teacher['unit']>;
}

export default function TeacherDetailBody({
  teacher, selectedMonth, editing, form, setForm, saving, errorMessage, onSaveTeacher,
  onCancelEdit, records, rate, overtimeTeacher, overtimeHours, academicYear,
  substituteDraft, setSubstituteDraft, savingSubstitute, onSaveSubstitute, homeroomClasses, allowedTeacherUnits,
}: Props) {
  return (
    <div className={styles.body}>
      {editing && form && (
        <form className={styles.form} onSubmit={onSaveTeacher}>
          <label className={styles.field}>Овог<input className={styles.input} required value={form.last_name} onChange={(event) => setForm({ ...form, last_name: event.target.value })} /></label>
          <label className={styles.field}>Нэр<input className={styles.input} required value={form.first_name} onChange={(event) => setForm({ ...form, first_name: event.target.value })} /></label>
          <label className={styles.field}>Нэгж<select className={styles.input} value={form.unit} onChange={(event) => setForm({ ...form, unit: event.target.value as Teacher['unit'], subject: '' })}>
            {allowedTeacherUnits.map((unit) => <option key={unit} value={unit}>{unit}</option>)}
          </select></label>
          <label className={styles.field}>Заах хичээл<select className={styles.input} required value={form.subject} onChange={(event) => setForm({ ...form, subject: event.target.value })}>
            <option value="" disabled>Заах хичээл сонгох</option>
            {subjectsForUnit(form.unit).map((subject) => <option key={subject}>{subject}</option>)}
          </select></label>
          {errorMessage && <p className={styles.error} role="alert">{errorMessage}</p>}
          <div className={styles.formActions}>
            <button className={styles.primaryButton} type="submit" disabled={saving}>{saving ? 'Хадгалж байна...' : 'Хадгалах'}</button>
            <button className={styles.secondaryButton} type="button" onClick={onCancelEdit}>Буцах</button>
          </div>
        </form>
      )}

      <div className={styles.stats}>
        <Stat label="Сарын ирц" value={`${rate}%`} />
        <Stat label="Бүртгэлтэй өдөр" value={String(records.length)} />
        <Stat label="7 хоногийн норм" value="19" />
        <Stat label="Хуваарийн/илүү цаг" value={`${overtimeTeacher?.scheduled_hours ?? 0} / ${overtimeTeacher?.overtime_hours ?? overtimeHours}`} />
      </div>

      {academicYear && (
        <section className={styles.section}>
          <div className={styles.sectionHeader}>
            <h3 className={styles.sectionTitle}>Орлон заасан цаг</h3>
            <span className={styles.monthBadge}>{selectedMonth}</span>
          </div>
          <div className={`${styles.formActions} ${styles.substituteActions}`}>
            <label className={[styles.field, "xstyle-b4192195fa"].filter(Boolean).join(' ')} >
              Орлон заасан цаг
              <input
                className={styles.input}
                type="number"
                min={0}
                max={400}
                step={0.5}
                value={substituteDraft}
                onChange={(event) => setSubstituteDraft(Math.max(0, Number(event.target.value)))}
              />
            </label>
            <button className={`${styles.primaryButton} ${styles.substituteButton}`} type="button" disabled={savingSubstitute} onClick={onSaveSubstitute}>
              {savingSubstitute ? 'Хадгалж байна...' : 'Орлон цаг нэмэх'}
            </button>
          </div>
          {overtimeTeacher && (
            <p className={[styles.empty, "xstyle-8bb152de9c"].filter(Boolean).join(' ')} >
              Бодит цаг: {overtimeTeacher.actual_hours} · Норм: {overtimeTeacher.norm_hours} · Илүү цаг: {overtimeTeacher.overtime_hours}
            </p>
          )}
        </section>
      )}

      <section className={styles.section}>
        <div className={styles.sectionHeader}><h3 className={styles.sectionTitle}>Даасан анги</h3></div>
        {homeroomClasses.length === 0 ? <p className={styles.empty}>Даасан анги сонгоогүй байна.</p> : (
          <ul className={styles.classList}>{homeroomClasses.map((item) => (
            <li className={styles.classItem} key={`${item.grade}-${item.section}`}>{item.grade}-р анги · {item.section} бүлэг</li>
          ))}</ul>
        )}
      </section>

      <section className={styles.section}>
        <div className={styles.sectionHeader}>
          <h3 className={styles.sectionTitle}>Сарын ирц</h3>
          <span className={styles.monthBadge}>{selectedMonth}</span>
        </div>
        <AttendanceMonthGrid month={selectedMonth} records={records} />
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return <div className={styles.stat}><span className={styles.statLabel}>{label}</span><b className={styles.statValue}>{value}</b></div>;
}
