import type { TeachingScheduleAssignment } from '../../types';
import { assessmentSubjectsForUnit } from './classSubjects';

export type HomeroomClass = {
  grade: number;
  section: string;
  homeroom?: boolean;
};

type EvaluationClass = {
  grade: number;
  section: string;
  subject: string;
};

function subjectKey(subject: string) {
  return subject.trim().toLocaleLowerCase();
}

export function evaluationClassesFor(
  unit: string,
  evaluationDate: string,
  teachingSchedule: TeachingScheduleAssignment[],
  homeroomClasses: HomeroomClass[],
): EvaluationClass[] {
  const classes = new Map<string, EvaluationClass>();
  if (unit.trim().toUpperCase() === 'БАЗАН') {
    const subjects = assessmentSubjectsForUnit(unit);
    for (const homeroom of homeroomClasses) {
      if (!homeroom.homeroom || homeroom.grade < 1 || homeroom.grade > 5) continue;
      for (const subject of subjects) {
        const key = `${homeroom.grade}-${homeroom.section}-${subjectKey(subject)}`;
        classes.set(key, { grade: homeroom.grade, section: homeroom.section, subject });
      }
    }
    return [...classes.values()];
  }

  const allowedSubjects = new Set(assessmentSubjectsForUnit(unit).map(subjectKey));
  for (const assignment of teachingSchedule) {
    if (evaluationDate < assignment.start_date || evaluationDate > assignment.end_date) continue;
    if (assignment.grade < 6 || assignment.grade > 12) continue;
    if (!allowedSubjects.has(subjectKey(assignment.subject))) continue;
    const key = `${assignment.grade}-${assignment.section}-${subjectKey(assignment.subject)}`;
    classes.set(key, {
      grade: assignment.grade,
      section: assignment.section,
      subject: assignment.subject,
    });
  }
  return [...classes.values()];
}
