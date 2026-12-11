'use client';

import { FormEvent, useEffect, useState } from 'react';
import { backendBaseUrl, fetchWithAuth } from '../../../lib/backendApi';
import { supabase } from '../../../lib/supabaseClient';
import { Teacher } from '../types';
import TeacherDetailBody, { TeacherEditForm } from './TeacherDetailBody';
import styles from '../../styles/TeacherDetailModal.module.css';
import {
  getOvertimeReport,
  listAcademicYears,
  OvertimeReport,
  saveTeacherSubstituteHours,
} from './schoolScheduleApi';

interface Props {
  teacher: Teacher | null;
  selectedMonth: string;
  allowedTeacherUnits: Array<Teacher['unit']>;
  onClose: () => void;
  onTeacherUpdated: (teacher: Teacher) => void;
}

export default function TeacherDetailModal({ teacher, selectedMonth, allowedTeacherUnits, onClose, onTeacherUpdated }: Props) {
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [overtimeReport, setOvertimeReport] = useState<OvertimeReport | null>(null);
  const [academicYear, setAcademicYear] = useState('');
  const [substituteDraft, setSubstituteDraft] = useState(0);
  const [savingSubstitute, setSavingSubstitute] = useState(false);
  const [form, setForm] = useState<TeacherEditForm | null>(() => teacher ? {
    first_name: teacher.first_name,
    last_name: teacher.last_name,
    unit: teacher.unit,
    subject: teacher.subject,
  } : null);

  useEffect(() => {
    if (!teacher) {
      setForm(null);
      setEditing(false);
      return;
    }
    setForm({
      first_name: teacher.first_name,
      last_name: teacher.last_name,
      unit: teacher.unit,
      subject: teacher.subject,
    });
  }, [teacher?.auth_id, teacher?.first_name, teacher?.last_name, teacher?.unit, teacher?.subject]);

  useEffect(() => {
    if (!teacher?.auth_id) {
      setOvertimeReport(null);
      setAcademicYear('');
      setSubstituteDraft(0);
      return;
    }
    let active = true;
    setOvertimeReport(null);
    void listAcademicYears()
      .then(async (years) => {
        const monthStart = `${selectedMonth}-01`;
        const year = years.find((item) =>
          monthStart >= item.start_date && monthStart <= item.end_date,
        );
        if (!year) return;
        if (active) setAcademicYear(year.academic_year);
        const report = await getOvertimeReport(year.academic_year, selectedMonth);
        if (!active) return;
        setOvertimeReport(report);
        const own = report.teachers.find((item) => item.teacher_id === teacher.auth_id);
        setSubstituteDraft(own?.substitute_hours ?? 0);
      })
      .catch(() => {
        if (active) setOvertimeReport(null);
      });
    return () => { active = false; };
  }, [teacher?.auth_id, selectedMonth]);

  if (!teacher) return null;
  const records = (teacher.daily_records ?? []).filter((record) =>
    typeof record.date === 'string' && record.date.startsWith(selectedMonth),
  );
  const present = records.filter((record) => record.status === 'Ирсэн').length;
  const rate = records.length ? Math.round((present / records.length) * 100) : 0;
  const homeroomClasses = (teacher.teaching_classes ?? []).filter((item) => item.homeroom);
  const overtimeTeacher = overtimeReport?.teachers.find((item) => item.teacher_id === teacher.auth_id);

  async function saveTeacher(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form || !teacher?.auth_id) return;
    setSaving(true);
    setErrorMessage('');
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error('Нэвтрэх эрх дууссан байна.');
      const response = await fetchWithAuth(`${backendBaseUrl}/api/teachers/${teacher.auth_id}`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.detail ?? 'Мэдээлэл шинэчлэгдсэнгүй.');
      onTeacherUpdated({ ...teacher, ...result.teacher });
      setEditing(false);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Мэдээлэл шинэчлэгдсэнгүй.');
    } finally {
      setSaving(false);
    }
  }

  async function saveSubstitute() {
    if (!teacher?.auth_id || !academicYear) return;
    setSavingSubstitute(true);
    setErrorMessage('');
    try {
      await saveTeacherSubstituteHours(
        academicYear,
        selectedMonth,
        teacher.auth_id,
        substituteDraft,
      );
      try {
        const refreshed = await getOvertimeReport(academicYear, selectedMonth);
        setOvertimeReport(refreshed);
        const own = refreshed.teachers.find((item) => item.teacher_id === teacher.auth_id);
        if (own) {
          setSubstituteDraft(own.substitute_hours);
          onTeacherUpdated({
            ...teacher,
            weekly_teaching_hours: own.weekly_base_hours + own.weekly_even_hours + own.weekly_odd_hours,
            scheduled_hours: own.scheduled_hours,
            substitute_hours: own.substitute_hours,
            norm_hours: own.norm_hours,
            overtime_hours: own.overtime_hours,
          });
        }
      } catch {
        onTeacherUpdated({
          ...teacher,
          substitute_hours: substituteDraft,
        });
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Орлон заасан цаг хадгалагдсангүй.');
    } finally {
      setSavingSubstitute(false);
    }
  }

  return (
    <div className={styles.overlay} onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className={styles.dialog} role="dialog" aria-modal="true" aria-labelledby="teacher-detail-title">
        <header className={styles.header}>
          <div className={styles.identity}>
            <h2 className={styles.title} id="teacher-detail-title">{teacher.last_name} {teacher.first_name}</h2>
            <p className={styles.subtitle}>{teacher.email} <span aria-hidden="true">·</span> {teacher.unit} <span aria-hidden="true">·</span> {teacher.subject}</p>
          </div>
          <div className={styles.headerActions}>
            {!editing && <button className={styles.primaryButton} type="button" onClick={() => {
              setForm({ first_name: teacher.first_name, last_name: teacher.last_name, unit: teacher.unit, subject: teacher.subject });
              setErrorMessage('');
              setEditing(true);
            }}>Мэдээлэл засах</button>}
            <button className={styles.button} type="button" onClick={onClose}>Хаах</button>
          </div>
        </header>

        <TeacherDetailBody
          teacher={teacher}
          selectedMonth={selectedMonth}
          editing={editing}
          form={form}
          setForm={setForm}
          saving={saving}
          errorMessage={errorMessage}
          onSaveTeacher={saveTeacher}
          onCancelEdit={() => { setEditing(false); setErrorMessage(''); }}
          records={records}
          rate={rate}
          overtimeTeacher={overtimeTeacher}
          overtimeHours={teacher.overtime_hours ?? 0}
          academicYear={academicYear}
          substituteDraft={substituteDraft}
          setSubstituteDraft={setSubstituteDraft}
          savingSubstitute={savingSubstitute}
          onSaveSubstitute={() => void saveSubstitute()}
          homeroomClasses={homeroomClasses}
          allowedTeacherUnits={allowedTeacherUnits}
        />
      </section>
    </div>
  );
}
