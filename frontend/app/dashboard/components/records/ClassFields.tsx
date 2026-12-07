'use client';

interface Props {
  unit: string;
  subjects: string[];
  allowedClasses?: { grade: number; section: string; subject: string }[];
  grade: number;
  section: string;
  subject: string;
  onGradeChange: (grade: number) => void;
  onSectionChange: (section: string) => void;
  onSubjectChange: (subject: string) => void;
  evaluationSubjects?: boolean;
  hideSection?: boolean;
}

import {
  evaluationSubjectsForUnit,
  gradesForUnit,
  sections,
  SUBJECTS,
  subjectsForUnit,
} from './classSubjects';
export {
  CURRICULUM_SUBJECTS_BY_BAND,
  curriculumSubjectsForGrade,
  EVALUATION_SUBJECTS_BY_UNIT,
  evaluationSubjectsForUnit,
  gradesForUnit,
  romanGrade,
  SUBJECTS,
  SUBJECTS_BY_UNIT,
  subjectsForUnit,
} from './classSubjects';

export default function ClassFields({
  unit, subjects, allowedClasses, grade, section, subject,
  onGradeChange, onSectionChange, onSubjectChange,
  evaluationSubjects = false, hideSection = false,
}: Props) {
  const grades = allowedClasses
    ? [...new Set(allowedClasses.map((item) => item.grade))].sort((first, second) => first - second)
    : gradesForUnit(unit);
  const availableSections = allowedClasses
    ? [...new Set(allowedClasses.filter((item) => item.grade === grade).map((item) => item.section))]
      .sort((first, second) => first.localeCompare(second))
    : sections;
  const ownSubjects = subjects.map((item) => item.trim()).filter(Boolean);
  const subjectOptions = [...new Set([
    ...(allowedClasses
      ? allowedClasses
        .filter((item) => item.grade === grade && item.section === section)
        .map((item) => item.subject)
      : [
        ...ownSubjects,
        ...(evaluationSubjects ? evaluationSubjectsForUnit(unit) : subjectsForUnit(unit)),
      ]),
  ])];
  return (
    <div className="xstyle-e6f2bea738" style={{ "gridTemplateColumns": (`repeat(${hideSection ? 2 : 3}, minmax(0, 1fr))`) }}>
      <label className="xstyle-3f4410dd83">
        Анги
        <select required value={grade || ''} onChange={(event) => {
          onGradeChange(Number(event.target.value));
          if (allowedClasses) {
            onSectionChange('');
            onSubjectChange('');
          }
        }} className="xstyle-9a23448ec5">
          <option value="" disabled>Анги сонгох</option>
          {grades.map((item) => <option key={item} value={item}>{item}-р анги</option>)}
        </select>
      </label>
      {!hideSection && (
        <label className="xstyle-3f4410dd83">
          Бүлэг
          <select required value={section} onChange={(event) => {
            onSectionChange(event.target.value);
            if (allowedClasses) onSubjectChange('');
          }} className="xstyle-9a23448ec5">
            <option value="" disabled>Бүлэг сонгох</option>
            {availableSections.map((item) => <option key={item}>{item}</option>)}
          </select>
        </label>
      )}
      <label className="xstyle-3f4410dd83">
        Хичээл
        <select required value={subject} onChange={(event) => onSubjectChange(event.target.value)} className="xstyle-9a23448ec5">
          <option value="" disabled>Хичээл сонгох</option>
          {subjectOptions.map((item) => <option key={item}>{item}</option>)}
        </select>
      </label>
    </div>
  );
}
