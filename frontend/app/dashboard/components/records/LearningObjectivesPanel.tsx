'use client';

import { useEffect, useMemo, useState } from 'react';
import { Download, Eye, FileSpreadsheet, Trash2 } from 'lucide-react';
import { EVALUATION_SUBJECTS_BY_UNIT, SUBJECTS, SUBJECTS_BY_UNIT } from './ClassFields';
import LearningObjectiveUploadDialog from './LearningObjectiveUploadDialog';
import LearningObjectiveWorkbookViewer from './LearningObjectiveWorkbookViewer';
import { cloudinaryDownloadUrl } from './cloudinaryUrls';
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

export default function LearningObjectivesPanel() {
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
      </header>
      <p>Анги сонгоод хичээл бүрийн зорилтын XLSX файлыг нэмэх, харах эсвэл устгана.</p>
      <p>Нийцлийн шалгалт идэвхжсэн үед төлөвлөгөөний агуулгыг суралцахуйн зорилттой харьцуулна. AI-ийн хариуг менежер заавал нягтална.</p>
      {errorMessage && <p role="alert" className="xstyle-e1799de988">{errorMessage}</p>}
      <label style={{ display: 'inline-flex', gap: 8, alignItems: 'center', margin: '12px 0' }}>
        Анги
        <select value={grade} onChange={(event) => setGrade(Number(event.target.value))} className="xstyle-9a23448ec5">
          {Array.from({ length: 12 }, (_, index) => index + 1).map((item) => <option key={item} value={item}>{item}-р анги</option>)}
        </select>
      </label>
      <button type="button" disabled={loading || busy} onClick={() => void loadRecords()} className="xstyle-d1803029a8">Жагсаалт шинэчлэх</button>
      {loading ? <p>Суралцахуйн зорилт ачаалж байна...</p> : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 12 }}>
          {visibleSubjects.map((subject) => {
            const subjectRecords = recordsBySubject.get(normalizeSubject(subject)) ?? [];
            return (
              <article key={normalizeSubject(subject)} style={{ minHeight: 88, border: '1px solid #cbd5e1', borderRadius: 10, padding: 14, display: 'grid', gridTemplateRows: '1fr auto', gap: 10 }}>
                <strong>{subject}</strong>
                {subjectRecords.length ? (
                  subjectRecords.map((record) => (
                    <div key={record.id} style={{ display: 'grid', gap: 8 }}>
                      <div style={{
                        position: 'relative',
                        minHeight: 98,
                        padding: '14px 74px 14px 58px',
                        border: '1px solid #dbe3ec',
                        borderRadius: 9,
                        background: 'linear-gradient(135deg, #ffffff, #f1f5f9)',
                        boxShadow: '0 2px 6px rgba(15, 23, 42, 0.06)',
                      }}>
                        <FileSpreadsheet size={34} aria-hidden="true" style={{ position: 'absolute', left: 14, top: 16, color: '#15803d' }} />
                        <div style={{
                          position: 'absolute',
                          top: 8,
                          right: 8,
                          display: 'flex',
                          gap: 5,
                          padding: 4,
                          borderRadius: 8,
                          background: 'rgba(255, 255, 255, 0.78)',
                          boxShadow: '0 1px 5px rgba(15, 23, 42, 0.12)',
                        }}>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => setPreviewTarget(record)}
                            aria-label={`${record.document_name} харах`}
                            title="Файлыг харах"
                            style={{ opacity: 0.76, display: 'grid', placeItems: 'center', border: 0, borderRadius: 6, padding: 7, background: '#e2e8f0', color: '#0f172a', cursor: busy ? 'not-allowed' : 'pointer' }}
                          >
                            <Eye size={16} aria-hidden="true" />
                          </button>
                          {record.document_url && (
                            <a
                              href={cloudinaryDownloadUrl(record.document_url, record.document_name)}
                              aria-label={`${record.document_name} татах`}
                              title="Файл татах"
                              style={{ opacity: 0.76, display: 'grid', placeItems: 'center', borderRadius: 6, padding: 7, background: '#e2e8f0', color: '#0f172a' }}
                            >
                              <Download size={16} aria-hidden="true" />
                            </a>
                          )}
                        </div>
                        <small style={{ display: 'block', marginBottom: 5, color: '#475569', fontWeight: 700 }}>XLSX ФАЙЛ</small>
                        <span title={record.document_name} style={{ display: 'block', overflowWrap: 'anywhere', fontWeight: 600, fontSize: 13 }}>{record.document_name}</span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                        <button type="button" disabled={busy} onClick={() => void remove(record)} className="xstyle-d1803029a8">
                          <Trash2 size={14} aria-hidden="true" /> Устгах
                        </button>
                      </div>
                    </div>
                  ))
                ) : (
                  <button
                    type="button"
                    onClick={() => { setUploadSubject(subject); setUploadOpen(true); }}
                    aria-label={`${grade}-р ангийн ${subject} суралцахуйн зорилт нэмэх`}
                    className="learning-objective-add-button"
                  >
                    +
                  </button>
                )}
              </article>
            );
          })}
        </div>
      )}

      {uploadOpen && (
        <LearningObjectiveUploadDialog
          grade={grade}
          subject={uploadSubject}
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
