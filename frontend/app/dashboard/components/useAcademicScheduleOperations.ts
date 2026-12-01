'use client';

import { ChangeEvent, useEffect, useState } from 'react';
import { schoolMonth } from '../../../lib/schoolDate';
import { errorText } from './academicScheduleMessages';
import {
  OvertimeReport,
  ScheduleStatus,
  downloadScheduleTemplate,
  downloadSavedSchedule as downloadSavedScheduleFile,
  getOvertimeReport,
  getScheduleStatus,
  importSchedule,
  saveSubstituteHours,
} from './schoolScheduleApi';
import type { AcademicYearData } from './useAcademicYearData';

export default function useAcademicScheduleOperations(
  data: AcademicYearData,
  setErrorMessage: (message: string) => void,
  setSuccessMessage: (message: string) => void,
) {
  const [month, setMonth] = useState(schoolMonth);
  const [report, setReport] = useState<OvertimeReport | null>(null);
  const [uploading, setUploading] = useState(false);
  const [calculating, setCalculating] = useState(false);
  const [savingSubstitutes, setSavingSubstitutes] = useState(false);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    setReport(null);
  }, [data.draft.academic_year, data.draft.terms, data.savedYear, data.selectedTermId]);

  useEffect(() => {
    if (!data.savedYear) {
      setReport(null);
      return;
    }
    const firstMonth = data.draft.start_date.slice(0, 7);
    const lastMonth = data.draft.end_date.slice(0, 7);
    if (firstMonth && lastMonth && (month < firstMonth || month > lastMonth)) {
      setMonth(firstMonth);
      setReport(null);
    }
  }, [data.draft.start_date, data.draft.end_date, data.savedYear, month]);

  const changeMonth = (nextMonth: string) => {
    setMonth(nextMonth);
    setReport(null);
  };

  const downloadTemplate = async () => {
    setDownloading(true);
    setErrorMessage('');
    try {
      const blob = await downloadScheduleTemplate(data.draft.academic_year);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'teacher_schedule_template.xlsx';
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      setErrorMessage(errorText(error, 'Хуваарийн загварыг татаж чадсангүй.'));
    } finally {
      setDownloading(false);
    }
  };

  const downloadSavedSchedule = async (termId?: string) => {
    setDownloading(true);
    setErrorMessage('');
    try {
      const blob = await downloadSavedScheduleFile(data.draft.academic_year, termId);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `${data.draft.academic_year}_teacher_schedule.xlsx`;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      setErrorMessage(errorText(error, 'Хадгалагдсан хуваарийг татаж чадсангүй.'));
    } finally {
      setDownloading(false);
    }
  };

  const uploadSchedule = async (event: ChangeEvent<HTMLInputElement>, termId?: string) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !data.savedYear) return;
    const targetTermId = termId || data.selectedTermId || undefined;
    if (targetTermId) data.setSelectedTermId(targetTermId);
    setUploading(true);
    setErrorMessage('');
    setSuccessMessage('');
    try {
      const result = await importSchedule(data.draft.academic_year, file, targetTermId);
      const homeroomSummary = result.homeroom_teachers
        ? ` ${result.homeroom_teachers} багшийн даасан ангийн мэдээлэл шинэчлэгдлээ (${result.homeroom_classes} анги).`
        : '';
      setSuccessMessage(`${result.teachers} багшийн ${result.imported_lessons} хичээлийн цаг импортлогдлоо.${homeroomSummary} Өмнөх хуваарь бүхэлдээ шинэчлэгдсэн.`);
      try {
        if (targetTermId) {
          const status = await getScheduleStatus(data.draft.academic_year, targetTermId);
          data.setTermStatuses((current) => ({ ...current, [targetTermId]: status }));
        }
      } catch (error) {
        setErrorMessage(errorText(error, 'Хуваарийн төлөв шинэчлэгдсэнгүй.'));
      }
      await calculateReport();
    } catch (error) {
      const detail = errorText(error, 'Хуваарийн файл импортлогдсонгүй.');
      setErrorMessage(detail);
      try {
        const status = await getScheduleStatus(data.draft.academic_year, targetTermId);
        if (targetTermId) data.setTermStatuses((current) => ({ ...current, [targetTermId]: status }));
      } catch (statusError) {
        setErrorMessage(`${detail} ${errorText(statusError, 'Хуваарийн төлөв уншигдсангүй.')}`);
      }
    } finally {
      setUploading(false);
    }
  };

  const calculateReport = async () => {
    if (!data.savedYear) {
      setErrorMessage('Эхлээд хичээлийн жилийн бүтцийг хадгална уу.');
      return;
    }
    setCalculating(true);
    setErrorMessage('');
    try {
      setReport(await getOvertimeReport(data.draft.academic_year, month));
    } catch (error) {
      setErrorMessage(errorText(error, 'Сарын цагийн тооцоолол хийгдсэнгүй.'));
    } finally {
      setCalculating(false);
    }
  };

  const saveSubstitutes = async () => {
    if (!report) return;
    setSavingSubstitutes(true);
    setErrorMessage('');
    setSuccessMessage('');
    try {
      await saveSubstituteHours(data.draft.academic_year, report.month, report.teachers);
      setSuccessMessage('Орлон заасан цаг хадгалагдаж, тооцоолол шинэчлэгдлээ.');
      setReport(await getOvertimeReport(data.draft.academic_year, report.month));
    } catch (error) {
      setErrorMessage(errorText(error, 'Орлон заасан цаг хадгалагдсангүй.'));
    } finally {
      setSavingSubstitutes(false);
    }
  };

  const setSubstituteHours = (teacherId: string, value: number) => {
    setReport((current) => current && ({
      ...current,
      teachers: current.teachers.map((teacher) => teacher.teacher_id === teacherId
        ? {
          ...teacher,
          substitute_hours: value,
          actual_hours: teacher.active_workdays ? teacher.scheduled_hours + value : 0,
          overtime_hours: Math.max(0, (teacher.active_workdays ? teacher.scheduled_hours + value : 0) - teacher.norm_hours),
        }
        : teacher),
    }));
  };

  return {
    month, changeMonth, report, setReport, uploading, calculating, savingSubstitutes, downloading,
    downloadTemplate, downloadSavedSchedule, uploadSchedule, calculateReport, saveSubstitutes,
    setSubstituteHours,
  };
}
