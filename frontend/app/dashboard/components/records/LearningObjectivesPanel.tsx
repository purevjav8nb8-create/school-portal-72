'use client';

import { useEffect, useMemo, useState } from 'react';
import { curriculumSubjectsForGrade } from './ClassFields';
import LearningObjectiveUploadDialog from './LearningObjectiveUploadDialog';
import LearningObjectiveFileCard from './LearningObjectiveFileCard';
import LearningObjectiveWorkbookViewer from './LearningObjectiveWorkbookViewer';
import { invalidateAdminReviewCache } from './adminReviewApi';
import { deleteLearningObjective, type LearningObjective, listLearningObjectives } from './learningObjectivesApi';
import { DASHBOARD_DATA_CHANGED_EVENT } from '../../../../lib/dashboardDataCache';

function normalizeSubject(subject: string) {
  return subject.trim().normalize('NFC').replace(/\s+/g, '').toLocaleLowerCase('mn-MN');
}

export default function LearningObjectivesPanel({
  allowedGrades,
}: {
  allowedGrades?: number[];
}) {
  const [records, setRecords] = useState<LearningObjective[]>([]);
  const [grade, setGrade] = useState(allowedGrades?.[0] ?? 1);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [uploadTargetSubject, setUploadTargetSubject] = useState(curriculumSubjectsForGrade(allowedGrades?.[0] ?? 1)[0]);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [previewTarget, setPreviewTarget] = useState<LearningObjective>();

  const recordsBySubject = useMemo(
    () => {
      const bySubject = new Map<string, LearningObjective[]>();
      for (const record of records.filter((item) => Number(item.grade) === grade)) {
        const key = normalizeSubject(record.subject);
        bySubject.set(key, [...(bySubject.get(key) ?? []), record]);
      }
      return bySubject;
    },
    [records, grade],
  );
  const subjects = useMemo(() => curriculumSubjectsForGrade(grade), [grade]);
  const visibleSubjects = useMemo(() => {
    const known = new Set(subjects.map(normalizeSubject));
    const extra = records
      .filter((record) => Number(record.grade) === grade)
      .map((record) => record.subject.trim())
      .filter((subject) => subject && !known.has(normalizeSubject(subject)));
    return [...subjects, ...new Set(extra)].sort((a, b) => a.localeCompare(b, 'mn'));
  }, [records, grade, subjects]);
  const loadRecords = async (refresh = false) => {
    setLoading(true);
    try {
      if (refresh) invalidateAdminReviewCache();
      setRecords(await listLearningObjectives());
      setErrorMessage('');
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Суралцахуйн зорилт уншигдсангүй.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === 'visible') void loadRecords();
    };
    void refresh();
    window.addEventListener(DASHBOARD_DATA_CHANGED_EVENT, refresh);
    return () => window.removeEventListener(DASHBOARD_DATA_CHANGED_EVENT, refresh);
  }, []);
  useEffect(() => {
    if (allowedGrades?.length && !allowedGrades.includes(grade)) setGrade(allowedGrades[0]);
  }, [allowedGrades, grade]);

  const remove = async (record: LearningObjective) => {
    if (!window.confirm(`${record.grade}-р ангийн ${record.subject} суралцахуйн зорилтыг устгах уу?`)) return;
    setBusy(true);
    setErrorMessage('');
    try {
      await deleteLearningObjective(record.id);
      setRecords((current) => current.filter((item) => item.id !== record.id));
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Суралцахуйн зорилт устгагдсангүй.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section>
      <header className="xstyle-60a8e58e9b">
        <h2 className="xstyle-0a3bd04ed3">Суралцахуйн зорилт</h2>
      </header>
      <p>Анги сонгоод хичээл бүрийн зорилтын XLSX файлыг нэмэх, харах эсвэл устгана.</p>
      <p>Энэ сан нь сургуулийн суралцахуйн зорилтын файлуудыг бүртгэнэ. Gemini-р хөтөлбөр, төлөвлөгөө шалгуулахад энд файл оруулах шаардлагагүй; AI материалыг анги, хичээлээр өөрийн мэдлэгт тулган үнэлнэ. AI-ийн хариуг менежер заавал нягтална.</p>
      {errorMessage && <p role="alert" className="xstyle-e1799de988">{errorMessage}</p>}
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 12, flexWrap: 'wrap', margin: '12px 0' }}>
        <label style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}>
          Анги
          <select value={grade} onChange={(event) => setGrade(Number(event.target.value))} className="xstyle-9a23448ec5">
            {(allowedGrades?.length ? allowedGrades : Array.from({ length: 12 }, (_, index) => index + 1))
              .map((item) => <option key={item} value={item}>{item}-р анги</option>)}
          </select>
        </label>
        <button
          type="button"
          disabled={loading || busy}
          onClick={() => void loadRecords(true)}
          className="xstyle-d1803029a8"
          style={{ background: loading || busy ? '#94a3b8' : '#2563eb', color: '#fff', border: 0, fontWeight: 700 }}
        >
          Жагсаалт шинэчлэх
        </button>
      </div>
      {loading ? <p>Суралцахуйн зорилт ачаалж байна...</p> : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 12 }}>
          {visibleSubjects.map((subject) => {
            const subjectRecords = recordsBySubject.get(normalizeSubject(subject)) ?? [];
            const supportedSubject = subjects.some((item) => normalizeSubject(item) === normalizeSubject(subject));
            return (
              <article key={normalizeSubject(subject)} style={{ minHeight: 88, border: '1px solid #cbd5e1', borderRadius: 10, padding: 14, display: 'grid', gridTemplateRows: '1fr auto', gap: 10 }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
                  <strong>{subject}</strong>
                  {!subjectRecords.length && (
                    <button
                      type="button"
                      disabled={loading || busy}
                      onClick={() => {
                        setUploadTargetSubject(subject);
                        setUploadOpen(true);
                      }}
                      aria-label={`${grade}-р ангийн ${subject} суралцахуйн зорилт нэмэх`}
                      title={`${subject} суралцахуйн зорилтын файл нэмэх`}
                      style={{
                        width: 30,
                        height: 30,
                        flexShrink: 0,
                        border: 0,
                        borderRadius: 7,
                        background: loading || busy ? '#94a3b8' : '#0f766e',
                        color: '#fff',
                        fontSize: 20,
                        fontWeight: 700,
                        lineHeight: 1,
                        cursor: loading || busy ? 'not-allowed' : 'pointer',
                      }}
                    >
                      +
                    </button>
                  )}
                </div>
                {subjectRecords.length ? (
                  subjectRecords.map((record) => (
                    <LearningObjectiveFileCard
                      key={record.id}
                      record={record}
                      busy={busy}
                      allowUpload={supportedSubject}
                      onView={() => setPreviewTarget(record)}
                      onUpload={() => {
                        setUploadTargetSubject(record.subject);
                        setUploadOpen(true);
                      }}
                      onDelete={() => void remove(record)}
                    />
                  ))
                ) : (
                  <small style={{ color: '#64748b' }}>Файл оруулаагүй байна</small>
                )}
                {!supportedSubject && subjectRecords.length > 0 && (
                  <small style={{ color: '#b45309' }}>Хичээлийн нэр өөрчлөгдсөн. Устгаад зөв нэрээр дахин оруулна уу.</small>
                )}
              </article>
            );
          })}
        </div>
      )}

      {uploadOpen && (
        <LearningObjectiveUploadDialog
          grade={grade}
          subject={recordsBySubject.get(normalizeSubject(uploadTargetSubject))?.[0]?.subject ?? uploadTargetSubject}
          onClose={() => setUploadOpen(false)}
          onSaved={loadRecords}
        />
      )}
      {previewTarget && (
        <LearningObjectiveWorkbookViewer
          key={previewTarget.id}
          objective={previewTarget}
          onClose={() => setPreviewTarget(undefined)}
        />
      )}
    </section>
  );
}
