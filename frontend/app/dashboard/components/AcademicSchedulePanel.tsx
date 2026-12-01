'use client';

import { useState } from 'react';
import { messageStyle } from './academicScheduleStyles';
import AcademicYearSection from './AcademicYearSection';
import OvertimeReportSection from './OvertimeReportSection';
import SchedulePreviewModal from './SchedulePreviewModal';
import useAcademicScheduleOperations from './useAcademicScheduleOperations';
import useAcademicYearActions from './useAcademicYearActions';
import useAcademicYearData from './useAcademicYearData';

export default function AcademicSchedulePanel() {
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [previewTermId, setPreviewTermId] = useState('');
  const data = useAcademicYearData(setErrorMessage, setSuccessMessage);
  const actions = useAcademicYearActions(data, setErrorMessage, setSuccessMessage);
  const operations = useAcademicScheduleOperations(data, setErrorMessage, setSuccessMessage);
  const previewTerm = data.draft.terms.find((term) => term.id === previewTermId);
  const previewStatus = previewTermId ? data.termStatuses[previewTermId] : undefined;

  return (
    <section style={{ display: 'grid', gap: 16 }}>
      <header>
        <h2 style={{ margin: 0 }}>Хичээлийн жил, хуваарь, илүү цаг</h2>
        <p style={{ margin: '6px 0 0', color: '#475569', fontSize: 13 }}>
          Багш бүрийн долоо хоногийн норм 19 цаг. Хуваарь болон улирлын өдрүүдээр сарын бодит цаг, норм, илүү цагийг автоматаар бодно.
        </p>
      </header>
      {errorMessage && <p role="alert" style={messageStyle('#b91c1c')}>{errorMessage}</p>}
      {successMessage && <p role="status" style={messageStyle('#15803d')}>{successMessage}</p>}
      <AcademicYearSection data={data} actions={actions} operations={operations} onPreview={setPreviewTermId} />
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
      <SchedulePreviewModal
        open={!!previewTerm && !!previewStatus}
        termName={previewTerm?.name || 'Сонгосон улирал'}
        lessons={previewStatus?.preview_lessons ?? []}
        onDownload={() => void operations.downloadSavedSchedule(previewTermId)}
        downloading={operations.downloading}
        onClose={() => setPreviewTermId('')}
      />
    </section>
  );
}
