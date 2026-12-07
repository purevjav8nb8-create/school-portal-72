'use client';

import { FormEvent, useEffect, useMemo, useState } from 'react';
import ClassFields from './ClassFields';
import FloatingComposer from './FloatingComposer';
import EvaluationTable, { EvaluationClassSummary } from './EvaluationTable';
import SharedEvaluationList from './SharedEvaluationList';
import { EVALUATION_LEVELS } from './evaluationTypes';
import type { EvaluationRecord } from './evaluationTypes';
import type { TeachingScheduleAssignment } from '../../types';
import { evaluationClassesFor } from './evaluationClasses';
import type { HomeroomClass } from './evaluationClasses';
import { schoolToday } from '../../../../lib/schoolDate';
export { EVALUATION_LEVELS } from './evaluationTypes';
export type { EvaluationRecord } from './evaluationTypes';

interface Props {
  unit: string;
  subjects: string[];
  teachingSchedule: TeachingScheduleAssignment[];
  homeroomClasses: HomeroomClass[];
  evaluations: EvaluationRecord[];
  onSubmit: (evaluation: Omit<EvaluationRecord, 'id' | 'createdAt'>) => Promise<void>;
  onDelete: (evaluationId: string) => Promise<void>;
  sharedEvaluations?: (EvaluationRecord & { evaluator?: string; evaluator_id?: string; evaluator_email?: string })[];
}



export default function EvaluationPanel({ unit, subjects, teachingSchedule, homeroomClasses, evaluations, onSubmit, onDelete, sharedEvaluations = [] }: Props) {
  const [grade, setGrade] = useState(0);
  const [section, setSection] = useState('');
  const [subject, setSubject] = useState('');
  const [levelCounts, setLevelCounts] = useState<Record<typeof EVALUATION_LEVELS[number], string>>(
    Object.fromEntries(EVALUATION_LEVELS.map((item) => [item, ''])) as Record<typeof EVALUATION_LEVELS[number], string>
  );
  const [averageScore, setAverageScore] = useState('');
  const [evaluationDate, setEvaluationDate] = useState(schoolToday);
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const availableClasses = useMemo(
    () => evaluationClassesFor(unit, evaluationDate, teachingSchedule, homeroomClasses),
    [unit, evaluationDate, teachingSchedule, homeroomClasses],
  );

  useEffect(() => {
    if (!availableClasses.length) {
      if (grade || section || subject) {
        setGrade(0);
        setSection('');
        setSubject('');
      }
      return;
    }
    if (grade && !availableClasses.some((item) => item.grade === grade)) {
      setGrade(0);
      setSection('');
      setSubject('');
      return;
    }
    if (section && !availableClasses.some((item) => item.grade === grade && item.section === section)) {
      setSection('');
      setSubject('');
      return;
    }
    if (subject && !availableClasses.some((item) => item.grade === grade && item.section === section && item.subject === subject)) {
      setSubject('');
    }
  }, [availableClasses, grade, section, subject]);

  const classes = useMemo<EvaluationClassSummary[]>(() => {
    const grouped = new Map<string, EvaluationRecord[]>();
    for (const record of evaluations) {
      const key = `${record.grade}-${record.section}-${record.subject}`;
      grouped.set(key, [...(grouped.get(key) ?? []), record]);
    }
    return [...grouped.entries()].map(([className, rows]) => {
      const byLevel = Object.fromEntries(rows.map((row) => [row.level, row.students_count])) as Record<string, number>;
      const students = rows.reduce((total, row) => total + row.students_count, 0);
      return {
        className,
        rows,
        counts: EVALUATION_LEVELS.map((level) => byLevel[level] ?? 0),
        students,
        average: rows[0]?.average_score ?? 0,
        date: rows.map((row) => row.evaluation_date).sort().at(-1) ?? '',
      };
    }).sort((firstGroup, secondGroup) => {
      const first = firstGroup.rows[0];
      const second = secondGroup.rows[0];
      return first.grade - second.grade || first.section.localeCompare(second.section) || first.subject.localeCompare(second.subject);
    });
  }, [evaluations]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setErrorMessage('');
    try {
      if (!availableClasses.some((item) => (
        item.grade === grade && item.section === section && item.subject === subject
      ))) {
        throw new Error('Сонгосон огноо, анги, хичээл таны үнэлгээний эрхэд тохирохгүй байна.');
      }
      const entries = EVALUATION_LEVELS
        .map((item) => ({ level: item, students_count: Number(levelCounts[item] || 0) }))
        .filter((item) => item.students_count > 0);
      if (entries.length === 0) throw new Error('Ядаж нэг түвшний хүүхдийн тоог оруулна уу.');
      for (const entry of entries) {
        await onSubmit({
          grade,
          section,
          subject,
          level: entry.level,
          students_count: entry.students_count,
          average_score: Number(averageScore),
          evaluation_date: evaluationDate,
        });
      }
      setLevelCounts(Object.fromEntries(EVALUATION_LEVELS.map((item) => [item, ''])) as Record<typeof EVALUATION_LEVELS[number], string>);
      setAverageScore('');
      return true;
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Үнэлгээ хадгалагдсангүй.');
      return false;
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="xstyle-af3283afff">
      <header>
        <h2 className="xstyle-7c9528ae61">Үнэлгээ</h2>
        <p className="xstyle-6498331997">Түвшин бүрийн үнэлэгдсэн хүүхдийн тоо, ангийн дундажийг оруулна.</p>
      </header>
      <SharedEvaluationList evaluations={sharedEvaluations} />
      <FloatingComposer title="Үнэлгээ оруулах" label="Үнэлгээ оруулах">
        {(close) => <form onSubmit={async (event) => { if (await submit(event)) close(); }} className="xstyle-3be3d706a0">
        {unit.trim().toUpperCase() === 'БАЗАН' && !availableClasses.length && <p role="status" className="xstyle-ea4c42e477">Танд даасан анги бүртгэгдээгүй байна.</p>}
        {unit.trim().toUpperCase() !== 'БАЗАН' && !teachingSchedule.length && <p role="status" className="xstyle-ea4c42e477">Таны хуваарьт хичээл бүртгэгдээгүй байна. Үнэлгээ оруулахын өмнө хуваарийг шинэчлүүлнэ үү.</p>}
        {unit.trim().toUpperCase() !== 'БАЗАН' && teachingSchedule.length > 0 && !availableClasses.length && <p role="status" className="xstyle-ea4c42e477">Сонгосон огноонд таны ЗАН-д тохирох хичээл хуваарьт алга.</p>}
        <ClassFields
          unit={unit}
          subjects={subjects}
          allowedClasses={availableClasses}
          grade={grade}
          section={section}
          subject={subject}
          onGradeChange={setGrade}
          onSectionChange={setSection}
          onSubjectChange={setSubject}
        />
        <div className="xstyle-47252d9917">
          {EVALUATION_LEVELS.map((item) => (
            <label key={item} className="xstyle-ffc05da478">{item}
              <input type="number" min="0" step="1" value={levelCounts[item]} onChange={(event) => setLevelCounts((current) => ({ ...current, [item]: event.target.value }))} className="xstyle-ba87868d46" />
            </label>
          ))}
        </div>
        <div className="xstyle-ac98c2521f">
          <label className="xstyle-ffc05da478">Дундаж үнэлгээ (0–100)
            <input required type="number" min="0" max="100" step="0.1" value={averageScore} onChange={(event) => setAverageScore(event.target.value)} className="xstyle-ba87868d46" />
          </label>
        </div>
        <label className="xstyle-ffc05da478">Үнэлсэн огноо
          <input required type="date" value={evaluationDate} onChange={(event) => setEvaluationDate(event.target.value)} className="xstyle-ba87868d46" />
        </label>
        {errorMessage && <p role="alert" className="xstyle-acd3307027">{errorMessage}</p>}
        <button type="submit" disabled={busy} className="xstyle-bb7f257811" style={{ "background": (busy ? '#cbd5e1' : 'var(--school-teal)') }}>
          {busy ? 'Хадгалж байна...' : 'Үнэлгээ хадгалах'}
        </button>
        </form>}
      </FloatingComposer>
      <EvaluationTable classes={classes} onDelete={onDelete} />
    </section>
  );
}
