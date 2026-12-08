'use client';

import { useMemo } from 'react';
import { formatTeacherName } from '../../utils/teacherName';
import { GradeBand, TeacherRecords } from './adminReviewTypes';
import { evaluationNotificationId, isValidEvaluationRecord } from '../../hooks/notificationData';
import EvaluationSummaryTable, { evaluationLevels } from './EvaluationSummaryTable';

const defaultGradeBand = { id: 'all', label: 'Бүгд', min: 1, max: 12 } as const;
const gradeBands = [
  defaultGradeBand,
  { id: 'primary', label: 'Бага (1–5)', min: 1, max: 5 },
  { id: 'middle', label: 'Дунд (6–9)', min: 6, max: 9 },
  { id: 'high', label: 'Ахлах (10–12)', min: 10, max: 12 },
] as const;

interface Props {
  records: TeacherRecords[];
  selectedBand: GradeBand;
  allowedBands?: GradeBand[];
  setSelectedBand: (band: GradeBand) => void;
  selectedSubject: string;
  setSelectedSubject: (subject: string) => void;
  unreadNotificationKeys?: ReadonlySet<string>;
  onEvaluationViewed?: (ids: string[]) => void;
}

export default function EvaluationSummary({
  records,
  selectedBand,
  allowedBands,
  setSelectedBand,
  selectedSubject,
  setSelectedSubject,
  unreadNotificationKeys = new Set(),
  onEvaluationViewed,
}: Props) {
  const summaries = useMemo(() => {
    const groups = new Map<string, {
      levels: Record<string, number>;
      students: number;
      weightedScore: number;
      teachers: Map<string, { name: string; email: string }>;
      notificationIds: Set<string>;
    }>();

    records.forEach((record) => {
      const latestEvaluation = [...record.evaluations].sort((left, right) =>
        String(right.createdAt ?? right.evaluation_date ?? right.id)
          .localeCompare(String(left.createdAt ?? left.evaluation_date ?? left.id)),
      )[0];
      record.evaluations.forEach((evaluation) => {
        if (!isValidEvaluationRecord(evaluation)) return;
        const grade = Number(evaluation.grade);
        const students = Number(evaluation.students_count);
        const average = Number(evaluation.average_score);
        const section = String(evaluation.section ?? '').trim();
        const subject = String(evaluation.subject ?? '').trim();

        const key = `${grade}-${section}-${subject}`;
        const current = groups.get(key) ?? {
          levels: {},
          students: 0,
          weightedScore: 0,
          teachers: new Map<string, { name: string; email: string }>(),
          notificationIds: new Set<string>(),
        };
        const teacherId = record.user_id || record.teacher.email || record.teacher.name;
        current.teachers.set(teacherId, {
          name: formatTeacherName(record.teacher.name),
          email: record.teacher.email,
        });
        current.levels[evaluation.level] = (current.levels[evaluation.level] ?? 0) + students;
        current.students += students;
        current.weightedScore += average * students;
        if (evaluation === latestEvaluation) {
          current.notificationIds.add(evaluationNotificationId(record.user_id, {
            createdAt: evaluation.createdAt,
            submittedAt: evaluation.evaluation_date,
            id: evaluation.id,
          }));
        }
        groups.set(key, current);
      });
    });

    return [...groups.entries()].map(([key, value]) => {
      const [grade, section, ...subjectParts] = key.split('-');
      const teachers = [...value.teachers.values()];
      const nameCounts = new Map<string, number>();
      teachers.forEach(({ name }) => nameCounts.set(name, (nameCounts.get(name) ?? 0) + 1));
      return {
        grade: Number(grade),
        section,
        subject: subjectParts.join('-'),
        levels: value.levels,
        students: value.students,
        teacherCount: teachers.length,
        teacherNames: teachers.map(({ name, email }) => (nameCounts.get(name) ?? 0) > 1 ? `${name} (${email})` : name).join(', '),
        average: value.students ? value.weightedScore / value.students : 0,
        notificationIds: [...value.notificationIds],
      };
    }).sort((left, right) =>
      left.grade - right.grade || left.section.localeCompare(right.section) || left.subject.localeCompare(right.subject),
    );
  }, [records]);

  const availableBands = allowedBands
    ? gradeBands.filter((item) => allowedBands.includes(item.id))
    : gradeBands;
  const band = availableBands.find((item) => item.id === selectedBand)
    ?? availableBands[0]
    ?? defaultGradeBand;
  const bandSummary = summaries.filter((item) => item.grade >= band.min && item.grade <= band.max);
  const subjects = [...new Set(bandSummary.map((item) => item.subject))].sort((a, b) => a.localeCompare(b));
  const activeSubject = subjects.includes(selectedSubject) ? selectedSubject : '';
  const rows = activeSubject ? bandSummary.filter((item) => item.subject === activeSubject) : bandSummary;
  const totals = rows.reduce((result, item) => {
    evaluationLevels.forEach((level) => { result.levels[level] += item.levels[level] ?? 0; });
    result.students += item.students;
    result.weightedScore += item.average * item.students;
    return result;
  }, {
    levels: Object.fromEntries(evaluationLevels.map((level) => [level, 0])) as Record<string, number>,
    students: 0,
    weightedScore: 0,
  });

  return (
    <section className="xstyle-d0160949b5">
      <h3 className="xstyle-7dfb540af2">Хичээлийн нэгтгэл</h3>
      <div className="xstyle-fbe0b4a689">
        {availableBands.map((item) => (
          <button key={item.id} type="button" onClick={() => { setSelectedBand(item.id); setSelectedSubject(''); }} className="xstyle-7c6260b991" style={{ "border": (`1px solid ${band.id === item.id ? 'var(--school-primary)' : '#cbd5e1'}`), "background": (band.id === item.id ? 'var(--school-primary)' : '#fff'), "color": (band.id === item.id ? '#fff' : '#334155') }}>
            {item.label}
          </button>
        ))}
      </div>
      {!subjects.length ? <p className="xstyle-7c9528ae61">Энэ түвшинд үнэлгээ оруулаагүй байна.</p> : <>
        <div className="xstyle-7dde2a689f">
          <button type="button" onClick={() => setSelectedSubject('')} className="xstyle-aa61d65cb2" style={{ "border": (`1px solid ${!activeSubject ? 'var(--school-teal)' : '#cbd5e1'}`), "background": (!activeSubject ? '#ccfbf1' : '#fff') }}>Бүх хичээл</button>
          {subjects.map((subject) => (
            <button key={subject} type="button" onClick={() => setSelectedSubject(subject)} className="xstyle-aa61d65cb2" style={{ "border": (`1px solid ${activeSubject === subject ? 'var(--school-teal)' : '#cbd5e1'}`), "background": (activeSubject === subject ? '#ccfbf1' : '#fff') }}>
              {subject}
            </button>
          ))}
        </div>
        <EvaluationSummaryTable
          rows={rows}
          activeSubject={activeSubject}
          totals={totals}
          unreadNotificationKeys={unreadNotificationKeys}
          onEvaluationViewed={onEvaluationViewed}
        />
      </>}
    </section>
  );
}
