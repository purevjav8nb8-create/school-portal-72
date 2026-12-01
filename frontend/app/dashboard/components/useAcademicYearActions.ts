'use client';

import { useState } from 'react';
import { createDefaultYear, gradeScopeText, parseGradeScope } from './academicScheduleUtils';
import { errorText } from './academicScheduleMessages';
import { deleteAcademicYear, saveAcademicYear } from './schoolScheduleApi';
import type { AcademicYearData } from './useAcademicYearData';

export default function useAcademicYearActions(
  data: AcademicYearData,
  setErrorMessage: (message: string) => void,
  setSuccessMessage: (message: string) => void,
) {
  const [savingYear, setSavingYear] = useState(false);
  const [deletingYear, setDeletingYear] = useState(false);

  const saveYear = async () => {
    let structure;
    try {
      structure = {
        ...data.draft,
        terms: data.draft.terms.map((term) => ({
          ...term,
          grades: parseGradeScope(data.scopeDraft[term.id] ?? gradeScopeText(term.grades)),
        })),
      };
    } catch (error) {
      setErrorMessage(errorText(error, 'Ангиудын хүрээ буруу байна.'));
      return;
    }
    setSavingYear(true);
    setErrorMessage('');
    setSuccessMessage('');
    try {
      const saved = await saveAcademicYear(structure);
      data.setYears((current) => [
        ...current.filter((item) => item.academic_year !== saved.academic_year),
        saved,
      ].sort((first, second) => second.start_date.localeCompare(first.start_date)));
      data.setDraft(saved);
      data.setSelectedTermId((current) => saved.terms.some((term) => term.id === current) ? current : saved.terms[0]?.id ?? '');
      data.setScopeDraft({});
      setSuccessMessage(`${saved.academic_year} оны хичээлийн жилийн бүтэц хадгалагдлаа.`);
    } catch (error) {
      setErrorMessage(errorText(error, 'Хичээлийн жилийн бүтэц хадгалагдсангүй.'));
    } finally {
      setSavingYear(false);
    }
  };

  const removeYear = async () => {
    if (!data.savedYear || savingYear || deletingYear) return;
    const academicYear = data.savedYear.academic_year;
    const confirmed = window.confirm(
      `${academicYear} хичээлийн жилийг устгах уу? Тухайн жилийн хуваарь болон орлон цагийн бүртгэл хамт устна. Энэ үйлдлийг буцаах боломжгүй.`,
    );
    if (!confirmed) return;
    setDeletingYear(true);
    setErrorMessage('');
    setSuccessMessage('');
    try {
      await deleteAcademicYear(academicYear);
      const remainingYears = data.years.filter((item) => item.academic_year !== academicYear);
      data.setYears(remainingYears);
      const next = remainingYears[0] ?? createDefaultYear(Number(academicYear.split('-')[0]));
      data.setDraft(next);
      data.setScopeDraft({});
      data.setYearText(next.academic_year.split('-')[0]);
      setSuccessMessage(`${academicYear} хичээлийн жил болон холбогдох өгөгдөл устгагдлаа.`);
    } catch (error) {
      setErrorMessage(errorText(error, 'Хичээлийн жилийг устгаж чадсангүй.'));
    } finally {
      setDeletingYear(false);
    }
  };

  return { savingYear, deletingYear, saveYear, removeYear };
}
