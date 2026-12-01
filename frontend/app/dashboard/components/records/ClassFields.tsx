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

const sections = ['А', 'Б', 'В', 'Г', 'Д', 'Е', 'Ё', 'Ж', 'З'];
export const SUBJECTS = ['Монгол хэл', 'Математик', 'Англи хэл', 'Орос хэл', 'Физик', 'Хими', 'Биологи', 'Газарзүй', 'Түүх', 'Нийгэм судлал', 'Мэдээллийн технологи', 'Дүрслэх урлаг', 'Хөгжим', 'Биеийн тамир', 'Технологи'];
export const SUBJECTS_BY_UNIT = {
  БАЗАН: ['Бага ангийн багш'],
  НУЗАН: ['Монгол хэл', 'Англи хэл', 'Орос хэл', 'Түүх', 'Нийгэм', 'Газар зүй'],
  БУЗАН: ['Математик', 'Физик', 'Хими', 'Биологи', 'Мэдээллийн технологи', 'Дүрслэх урлаг', 'Хөгжим', 'Биеийн тамир', 'Технологи'],
} as const;
export const EVALUATION_SUBJECTS_BY_UNIT = {
  БАЗАН: ['Монгол хэл', 'Математик', 'Хүн ба байгаль', 'Хүн ба нийгэм', 'Англи хэл', 'Дүрслэх урлаг', 'Хөгжим', 'Биеийн тамир', 'Технологи'],
  НУЗАН: SUBJECTS_BY_UNIT.НУЗАН,
  БУЗАН: SUBJECTS_BY_UNIT.БУЗАН,
} as const;

export function subjectsForUnit(unit: string): string[] {
  const normalizedUnit = unit.trim().toUpperCase() as keyof typeof SUBJECTS_BY_UNIT;
  return [...(SUBJECTS_BY_UNIT[normalizedUnit] ?? SUBJECTS)];
}

export function evaluationSubjectsForUnit(unit: string): string[] {
  const normalizedUnit = unit.trim().toUpperCase() as keyof typeof EVALUATION_SUBJECTS_BY_UNIT;
  return [...(EVALUATION_SUBJECTS_BY_UNIT[normalizedUnit] ?? SUBJECTS)];
}


export function gradesForUnit(unit: string) {
  const normalizedUnit = unit.trim().toUpperCase();
  if (normalizedUnit === 'БАЗАН') return [1, 2, 3, 4, 5];
  if (normalizedUnit === 'БУЗАН' || normalizedUnit === 'НУЗАН') return [6, 7, 8, 9, 10, 11, 12];
  // Profiles created before unit metadata was added must still be usable.
  return Array.from({ length: 12 }, (_, index) => index + 1);
}

export function romanGrade(grade: number) {
  return ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'][grade] ?? String(grade);
}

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
