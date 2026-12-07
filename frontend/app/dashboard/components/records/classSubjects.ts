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
export const CURRICULUM_SUBJECTS_BY_BAND = {
  primary: [
    'Монгол хэл',
    'Иргэний ёс зүйн боловсрол',
    'Математик',
    'Хүн ба байгаль',
    'Хүн ба нийгэм',
    'Дүрслэх урлаг технологи',
    'Хөгжим',
    'Биеийн тамир',
    'Эрүүл мэнд',
    'Англи хэл',
  ],
  middle: [
    'Монгол хэл',
    'Үндэсний бичиг',
    'Уран зохиол',
    'Математик',
    'Мэдээллийн технологи',
    'Биологи',
    'Физик',
    'Хими',
    'Монголын түүх',
    'Нийгэм судлал',
    'Иргэний ёс зүйн боловсрол',
    'Газар зүй',
    'Англи хэл',
    'Орос хэл',
    'Биеийн тамир',
    'Эрүүл мэнд',
    'Дүрслэх урлаг',
    'Дизайн зураг зүй, технологи',
  ],
  high: [
    'Монгол хэл',
    'Үндэсний бичиг',
    'Уран зохиол',
    'Математик',
    'Мэдээллийн технологи',
    'Биологи',
    'Физик',
    'Хими',
    'Монголын түүх',
    'Нийгэм судлал',
    'Иргэний ёс зүйн боловсрол',
    'Газар зүй',
    'Англи хэл',
    'Орос хэл',
    'Биеийн тамир',
    'Эрүүл мэнд',
    'Дизайн зураг зүй, технологи',
  ],
} as const;

const ASSESSMENT_SUBJECTS_BY_UNIT = {
  БАЗАН: CURRICULUM_SUBJECTS_BY_BAND.primary,
  НУЗАН: [
    'Монгол хэл',
    'Үндэсний бичиг',
    'Уран зохиол',
    'Монголын түүх',
    'Нийгэм судлал',
    'Иргэний ёс зүйн боловсрол',
    'Газар зүй',
    'Англи хэл',
    'Орос хэл',
  ],
  БУЗАН: [
    'Математик',
    'Мэдээллийн технологи',
    'Биологи',
    'Физик',
    'Хими',
    'Биеийн тамир',
    'Эрүүл мэнд',
    'Дүрслэх урлаг',
    'Дизайн зураг зүй, технологи',
  ],
} as const;

const sections = ['А', 'Б', 'В', 'Г', 'Д', 'Е', 'Ё', 'Ж', 'З'];

export function curriculumSubjectsForGrade(grade: number): string[] {
  if (grade >= 1 && grade <= 5) return [...CURRICULUM_SUBJECTS_BY_BAND.primary];
  if (grade >= 6 && grade <= 9) return [...CURRICULUM_SUBJECTS_BY_BAND.middle];
  if (grade >= 10 && grade <= 12) return [...CURRICULUM_SUBJECTS_BY_BAND.high];
  return [];
}

export function subjectsForUnit(unit: string): string[] {
  const normalizedUnit = unit.trim().toUpperCase() as keyof typeof SUBJECTS_BY_UNIT;
  return [...(SUBJECTS_BY_UNIT[normalizedUnit] ?? SUBJECTS)];
}

export function evaluationSubjectsForUnit(unit: string): string[] {
  const normalizedUnit = unit.trim().toUpperCase() as keyof typeof EVALUATION_SUBJECTS_BY_UNIT;
  return [...(EVALUATION_SUBJECTS_BY_UNIT[normalizedUnit] ?? SUBJECTS)];
}

export function assessmentSubjectsForUnit(unit: string): string[] {
  const normalizedUnit = unit.trim().toUpperCase() as keyof typeof ASSESSMENT_SUBJECTS_BY_UNIT;
  return [...(ASSESSMENT_SUBJECTS_BY_UNIT[normalizedUnit] ?? [])];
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

export { sections };
