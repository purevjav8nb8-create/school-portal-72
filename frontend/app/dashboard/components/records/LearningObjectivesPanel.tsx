'use client';

import { useEffect, useMemo, useState } from 'react';
import { EVALUATION_SUBJECTS_BY_UNIT, SUBJECTS, SUBJECTS_BY_UNIT } from './ClassFields';
import LearningObjectiveUploadDialog from './LearningObjectiveUploadDialog';
import LearningObjectiveFileCard from './LearningObjectiveFileCard';
import LearningObjectiveWorkbookViewer from './LearningObjectiveWorkbookViewer';
import ManagerGeminiSettings from '../ManagerGeminiSettings';
import { deleteLearningObjective, type LearningObjective, listLearningObjectives } from './learningObjectivesApi';

const subjects = [...new Map([
  ...SUBJECTS,
  ...SUBJECTS_BY_UNIT.БУЗАН,
  ...SUBJECTS_BY_UNIT.НУЗАН,
  ...EVALUATION_SUBJECTS_BY_UNIT.БАЗАН,
].map((subject) => [normalizeSubject(subject), subject])).values()].sort((a, b) => a.localeCompare(b, 'mn'));

function normalizeSubject(subject: string) {
  return subject.trim().normalize('NFC').replace(/\s+/g, '').toLocaleLowerCase('mn-MN');
}

export default function LearningObjectivesPanel({ isManager }: { isManager: boolean }) {
  const [records, setRecords] = useState<LearningObjective[]>([]);
  const [grade, setGrade] = useState(1);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [uploadSubject, setUploadSubject] = useState(subjects[0]);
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
  const visibleSubjects = useMemo(() => {
    const known = new Set(subjects.map(normalizeSubject));
    const extra = records
      .filter((record) => Number(record.grade) === grade)
      .map((record) => record.subject.trim())
      .filter((subject) => subject && !known.has(normalizeSubject(subject)));
    return [...subjects, ...new Set(extra)].sort((a, b) => a.localeCompare(b, 'mn'));
  }, [records, grade]);
  const selectedUploadSubject = visibleSubjects.includes(uploadSubject)
    ? uploadSubject
    : visibleSubjects[0] ?? '';

  const loadRecords = async () => {
    setLoading(true);
    try {
      setRecords(await listLearningObjectives());
      setErrorMessage('');
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Суралцахуйн зорилт уншигдсангүй.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void loadRecords(); }, []);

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
        {isManager && <ManagerGeminiSettings />}
      </header>
      <p>Анги сонгоод хичээл бүрийн зорилтын XLSX файлыг нэмэх, харах эсвэл устгана.</p>
      <p>Нийцлийн шалгалт идэвхжсэн үед төлөвлөгөөний агуулгыг суралцахуйн зорилттой харьцуулна. AI-ийн хариуг менежер заавал нягтална.</p>
      {errorMessage && <p role="alert" className="xstyle-e1799de988">{errorMessage}</p>}
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 12, flexWrap: 'wrap', margin: '12px 0' }}>
        <label style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}>
          Анги
          <select value={grade} onChange={(event) => setGrade(Number(event.target.value))} className="xstyle-9a23448ec5">
            {Array.from({ length: 12 }, (_, index) => index + 1).map((item) => <option key={item} value={item}>{item}-р анги</option>)}
          </select>
        </label>
        <label style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}>
          Хичээл
          <select value={selectedUploadSubject} onChange={(event) => setUploadSubject(event.target.value)} className="xstyle-9a23448ec5">
            {visibleSubjects.map((subject) => <option key={normalizeSubject(subject)} value={subject}>{subject}</option>)}
          </select>
        </label>
        <button
          type="button"
          disabled={loading || busy}
          onClick={() => void loadRecords()}
          className="xstyle-d1803029a8"
          style={{ background: loading || busy ? '#94a3b8' : '#2563eb', color: '#fff', border: 0, fontWeight: 700 }}
        >
          Жагсаалт шинэчлэх
        </button>
        <button
          type="button"
          disabled={loading || busy}
          onClick={() => setUploadOpen(true)}
          aria-label={`${grade}-р ангийн ${selectedUploadSubject} суралцахуйн зорилт нэмэх`}
          title="Суралцахуйн зорилтын файл нэмэх"
          style={{
            marginLeft: 'auto',
            width: 44,
            height: 44,
            border: 0,
            borderRadius: 9,
            background: loading || busy ? '#94a3b8' : '#0f766e',
            color: '#fff',
            fontSize: 24,
            fontWeight: 700,
            cursor: loading || busy ? 'not-allowed' : 'pointer',
            boxShadow: '0 3px 8px rgba(15, 118, 110, 0.25)',
          }}
        >
          +
        </button>
      </div>
      {loading ? <p>Суралцахуйн зорилт ачаалж байна...</p> : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 12 }}>
          {visibleSubjects.map((subject) => {
            const subjectRecords = recordsBySubject.get(normalizeSubject(subject)) ?? [];
            return (
              <article key={normalizeSubject(subject)} style={{ minHeight: 88, border: '1px solid #cbd5e1', borderRadius: 10, padding: 14, display: 'grid', gridTemplateRows: '1fr auto', gap: 10 }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
                  <strong>{subject}</strong>
                  <button
                    type="button"
                    disabled={loading || busy}
                    onClick={() => {
                      setUploadSubject(subject);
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
                </div>
                {subjectRecords.length ? (
                  subjectRecords.map((record) => (
                    <LearningObjectiveFileCard
                      key={record.id}
                      record={record}
                      busy={busy}
                      onView={() => setPreviewTarget(record)}
                      onDelete={() => void remove(record)}
                    />
                  ))
                ) : (
                  <small style={{ color: '#64748b' }}>Файл оруулаагүй байна</small>
                )}
              </article>
            );
          })}
        </div>
      )}

      {uploadOpen && (
        <LearningObjectiveUploadDialog
          grade={grade}
          subject={recordsBySubject.get(normalizeSubject(selectedUploadSubject))?.[0]?.subject ?? selectedUploadSubject}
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
