'use client';

import { useState } from 'react';
import { getMockSessionToken } from '../../../lib/authSession';
import { backendBaseUrl, fetchWithAuth } from '../../../lib/backendApi';
import { Teacher } from '../types';
import { gradesForUnit, romanGrade } from './records/ClassFields';
import { supabase } from '../../../lib/supabaseClient';

type TeachingClass = NonNullable<Teacher['teaching_classes']>[number];


interface Props {
  unit: string;
  initialClasses: TeachingClass[];
}

export default function TeachingClassesPanel({ unit, initialClasses }: Props) {
  const [classes, setClasses] = useState<TeachingClass[]>(initialClasses.filter((item) => item.homeroom));
  const grades = gradesForUnit(unit);
  const [grade, setGrade] = useState(grades[0]);
  const [section, setSection] = useState('А');
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const [addingClass, setAddingClass] = useState(false);

  const persistClasses = async (nextClasses: TeachingClass[]) => {
    const { data: { session } } = await supabase.auth.getSession();
    const mockToken = getMockSessionToken();
    const token = mockToken ?? session?.access_token;
    if (!token) throw new Error('Нэвтрэх эрх дууссан байна.');
    const response = await fetchWithAuth(`${backendBaseUrl}/api/teachers/me/homeroom-classes`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ classes: nextClasses.map(({ grade: classGrade, section: classSection }) => ({ grade: classGrade, section: classSection })) }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.detail ?? 'Даасан анги хадгалагдсангүй.');
  };

  const saveClasses = async (nextClasses: TeachingClass[]) => {
    setSaving(true);
    try {
      await persistClasses(nextClasses);
      setClasses(nextClasses);
      setAddingClass(false);
      setMessage('');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Даасан анги хадгалагдсангүй.');
    } finally {
      setSaving(false);
    }
  };

  const addClass = () => {
    if (classes.some((item) => item.grade === grade && item.section === section)) {
      setMessage('Энэ анги жагсаалтад байна.');
      return;
    }
    void saveClasses([...classes, { grade, section, weekly_hours: 0, homeroom: true }]);
  };

  return (
    <section className="xstyle-c331855693">
      <div className="homeroom-class-heading">
        <strong>Даасан анги</strong>
        {classes.length < 5 && (
          <button
            type="button"
            disabled={saving}
            onClick={() => setAddingClass((current) => !current)}
            className="homeroom-class-add"
            aria-label="Даасан анги нэмэх"
            title="Даасан анги нэмэх"
          >
            +
          </button>
        )}
      </div>
      {classes.map((item) => (
        <div key={`${item.grade}-${item.section}`} className="xstyle-b79528c661">
          <span>{romanGrade(item.grade)} анги {item.section}</span>
          <button type="button" disabled={saving} onClick={() => void saveClasses(classes.filter((current) => current !== item))} aria-label={`${item.grade}-р анги ${item.section} даасан ангиас хасах`} className="xstyle-067f9f813d">×</button>
        </div>
      ))}
      {addingClass && (
        <div role="dialog" aria-label="Даасан анги сонгох" className="homeroom-class-picker">
          <div className="homeroom-class-picker-title">
            <strong>Анги сонгох</strong>
            <button type="button" disabled={saving} onClick={() => setAddingClass(false)} aria-label="Цонх хаах">×</button>
          </div>
          <label>Анги
            <select value={grade} onChange={(event) => setGrade(Number(event.target.value))} className="xstyle-6063f96872">
              {grades.map((item) => <option key={item} value={item}>{romanGrade(item)} анги</option>)}
            </select>
          </label>
          <label>Бүлэг
            <select value={section} onChange={(event) => setSection(event.target.value)} className="xstyle-6063f96872">
              {['А', 'Б', 'В', 'Г', 'Д', 'Е', 'Ё', 'Ж', 'З', 'С'].map((item) => <option key={item}>{item}</option>)}
            </select>
          </label>
          <button type="button" disabled={saving} onClick={addClass} className="homeroom-class-save">
            {saving ? 'Хадгалж байна...' : 'Нэмэх'}
          </button>
        </div>
      )}
      {message && <small role="alert" className="xstyle-e1799de988">{message}</small>}
    </section>
  );
}
