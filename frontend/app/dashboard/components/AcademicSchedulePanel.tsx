'use client';

import { useState } from 'react';

import AcademicYearSection from './AcademicYearSection';
import OvertimeReportSection from './OvertimeReportSection';
import SchedulePreviewModal from './SchedulePreviewModal';
import useAcademicScheduleOperations from './useAcademicScheduleOperations';
import useAcademicYearActions from './useAcademicYearActions';
import useAcademicYearData from './useAcademicYearData';

export default function AcademicSchedulePanel({ managerMode = false }: { managerMode?: boolean }) {
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [previewTermId, setPreviewTermId] = useState('');
  const data = useAcademicYearData(setErrorMessage, setSuccessMessage, managerMode);
  const actions = useAcademicYearActions(data, setErrorMessage, setSuccessMessage);
  const operations = useAcademicScheduleOperations(data, setErrorMessage, setSuccessMessage);
  const previewTerm = data.draft.terms.find((term) => term.id === previewTermId);
  const previewStatus = previewTermId ? data.termStatuses[previewTermId] : undefined;

  return (
    <section className="xstyle-d7cadf5aff">
      <header>
        <h2 className="xstyle-7c9528ae61">{managerMode ? 'Орлон цагийн бүртгэл' : 'Хичээлийн жил, хуваарь, илүү цаг'}</h2>
        <p className="xstyle-a3aba3d4de">
          Багш бүрийн долоо хоногийн норм 19 цаг. Хуваарь болон улирлын өдрүүдээр сарын бодит цаг, норм, илүү цагийг автоматаар бодно.
        </p>
      </header>
      {errorMessage && <p role="alert" className={["xstyle-444ba78f98", "xstyle-e1799de988"].filter(Boolean).join(' ')} >{errorMessage}</p>}
      {successMessage && <p role="status" className={["xstyle-444ba78f98", "xstyle-44e9cdc483"].filter(Boolean).join(' ')} >{successMessage}</p>}
      {!managerMode && <AcademicYearSection data={data} actions={actions} operations={operations} onPreview={setPreviewTermId} />}
      <OvertimeReportSection
        startDate={data.draft.start_date}
        endDate={data.draft.end_date}
        month={operations.month}
        setMonth={operations.changeMonth}
        report={operations.report}
        savedYear={!!data.savedYear}
        calculating={operations.calculating}
        savingSubstitutes={operations.savingSubstitutes}
        calculateReport={operations.calculateReport}
        saveSubstitutes={operations.saveSubstitutes}
        setSubstituteHours={operations.setSubstituteHours}
      />
      {!managerMode && <SchedulePreviewModal
        open={!!previewTerm && !!previewStatus}
        termName={previewTerm?.name || 'Сонгосон улирал'}
        lessons={previewStatus?.preview_lessons ?? []}
        onDownload={() => void operations.downloadSavedSchedule(previewTermId)}
        downloading={operations.downloading}
        onClose={() => setPreviewTermId('')}
      />}
    </section>
  );
}
