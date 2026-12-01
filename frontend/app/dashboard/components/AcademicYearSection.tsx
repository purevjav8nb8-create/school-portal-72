'use client';

import { Eye, Trash2 } from 'lucide-react';
import { gradeScopeText } from './academicScheduleUtils';
import { buttonStyle, cardStyle, fieldStyle, inputStyle, sectionTitle } from './academicScheduleStyles';
import type { AcademicYearData } from './useAcademicYearData';

interface Props {
  data: AcademicYearData;
  actions: {
    savingYear: boolean;
    deletingYear: boolean;
    saveYear: () => Promise<void>;
    removeYear: () => Promise<void>;
  };
  operations: {
    downloading: boolean;
    uploading: boolean;
    downloadTemplate: () => Promise<void>;
    uploadSchedule: (event: React.ChangeEvent<HTMLInputElement>, termId?: string) => Promise<void>;
  };
  onPreview: (termId: string) => void;
}

export default function AcademicYearSection({ data, actions, operations, onPreview }: Props) {
  const { draft, savedYear, yearChoices, yearText, setYearText, loadingYears, chooseYear,
    createYear, setDraft, termStatuses, updateTerm, scopeDraft, updateTermGrades,
    selectedTermId, setSelectedTermId, setScopeDraft } = data;
  const { savingYear, deletingYear, saveYear, removeYear } = actions;
  const { downloading, uploading, downloadTemplate, uploadSchedule } = operations;

  return (
    <section style={cardStyle}>
      <h3 style={sectionTitle}>Хичээлийн жилийн бүтэц</h3>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'end', gap: 9 }}>
        <label style={fieldStyle}>Хадгалсан жил
          <select value={draft.academic_year} onChange={(event) => chooseYear(event.target.value)} style={inputStyle}>
            {yearChoices.map((year) => <option key={year} value={year}>{year}</option>)}
          </select>
        </label>
        <label style={fieldStyle}>Шинэ жилийн эхлэх он
          <input type="number" min={1900} max={2199} value={yearText} onChange={(event) => setYearText(event.target.value)} style={inputStyle} />
        </label>
        <button type="button" disabled={loadingYears} onClick={createYear} style={buttonStyle('#475569')}>Жил шинээр үүсгэх</button>
        {savedYear && <button type="button" disabled={savingYear || deletingYear} onClick={() => void removeYear()}
          aria-label="Сонгосон жилийг устгах" title="Сонгосон жилийг устгах"
          style={{ width: 36, height: 36, padding: 0, border: 'none', borderRadius: 8, background: '#fee2e2', color: '#ef4444', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: savingYear || deletingYear ? 'not-allowed' : 'pointer', opacity: savingYear || deletingYear ? 0.6 : 1 }}>
          <Trash2 size={17} aria-hidden="true" />
        </button>}
        {savedYear && <button type="button" disabled={downloading} onClick={() => void downloadTemplate()} style={{ ...buttonStyle('#475569'), marginLeft: 'auto' }}>
          {downloading ? 'Татаж байна...' : 'Загвар татах'}
        </button>}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 9, marginTop: 10 }}>
        <label style={fieldStyle}>Хичээлийн жилийн эхлэх өдөр
          <input type="date" value={draft.start_date} onChange={(event) => setDraft((current) => ({ ...current, start_date: event.target.value }))} style={inputStyle} />
        </label>
        <label style={fieldStyle}>Хичээлийн жилийн дуусах өдөр
          <input type="date" value={draft.end_date} onChange={(event) => setDraft((current) => ({ ...current, end_date: event.target.value }))} style={inputStyle} />
        </label>
      </div>
      <div style={{ display: 'grid', gap: 9, marginTop: 12 }}>
        {draft.terms.map((term, index) => {
          const termStatus = termStatuses[term.id];
          const hasOwnSchedule = termStatus?.uploaded && termStatus.source_term_id === term.id;
          return (
            <div key={term.id} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', alignItems: 'end', gap: 8, padding: 9, border: '1px solid #e2e8f0', borderRadius: 9 }}>
              <label style={fieldStyle}>Улирлын нэр
                <input value={term.name} maxLength={120} onChange={(event) => updateTerm(term.id, { name: event.target.value })} style={inputStyle} />
              </label>
              <label style={fieldStyle}>Эхлэх өдөр
                <input type="date" value={term.start_date} onChange={(event) => updateTerm(term.id, { start_date: event.target.value })} style={inputStyle} />
              </label>
              <label style={fieldStyle}>Дуусах өдөр
                <input type="date" value={term.end_date} onChange={(event) => updateTerm(term.id, { end_date: event.target.value })} style={inputStyle} />
              </label>
              <label style={fieldStyle}>Хамрах анги
                <input value={scopeDraft[term.id] ?? gradeScopeText(term.grades)} placeholder="Бүх анги" onChange={(event) => updateTermGrades(term.id, event.target.value)} style={inputStyle} />
              </label>
              <label style={fieldStyle}>Сургалтын хэлбэр
                <select value={term.modality} onChange={(event) => updateTerm(term.id, { modality: event.target.value as typeof term.modality })} style={inputStyle}>
                  <option value="in_person">Танхим</option><option value="online">Цахим</option>
                </select>
              </label>
              <div style={{ display: 'grid', gap: 6 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <label style={{ ...buttonStyle('#2563eb'), cursor: !savedYear || uploading ? 'not-allowed' : 'pointer', opacity: !savedYear || uploading ? 0.6 : 1, textAlign: 'center' }}>
                    {hasOwnSchedule ? 'Хуваарь шинэчлэх' : 'Хуваарь оруулах'}
                    <input type="file" accept=".xlsx" disabled={!savedYear || uploading} onChange={(event) => void uploadSchedule(event, term.id)} style={{ display: 'none' }} />
                  </label>
                  {hasOwnSchedule && <button type="button" onClick={() => onPreview(term.id)} aria-label={`${term.name} хуваарийг харах`} title={`${term.name} хуваарийг харах`}
                    style={{ width: 36, height: 36, padding: 0, border: '1px solid #bfdbfe', borderRadius: 8, background: '#eff6ff', color: '#1d4ed8', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                    <Eye size={17} aria-hidden="true" />
                  </button>}
                  <button type="button" disabled={draft.terms.length <= 1} aria-label={`${term.name || `Улирал ${index + 1}`} хасах`} title={`${term.name || `Улирал ${index + 1}`} хасах`}
                    onClick={() => {
                      setDraft((current) => ({ ...current, terms: current.terms.filter((item) => item.id !== term.id) }));
                      setScopeDraft((current) => { const next = { ...current }; delete next[term.id]; return next; });
                      if (selectedTermId === term.id) setSelectedTermId(draft.terms.find((item) => item.id !== term.id)?.id ?? '');
                    }}
                    style={{ width: 30, height: 30, padding: 0, border: 'none', borderRadius: 7, background: '#fecaca', color: '#b91c1c', fontWeight: 900, lineHeight: 1, cursor: draft.terms.length <= 1 ? 'not-allowed' : 'pointer', opacity: draft.terms.length <= 1 ? 0.45 : 1 }}>
                    <Trash2 size={15} aria-hidden="true" />
                  </button>
                </div>
                {termStatus?.uploaded && <span style={{ color: '#15803d', fontSize: 12 }}>
                  {termStatus.source_term_id && termStatus.source_term_id !== term.id
                    ? 'Өмнөх улирлын хуваариар тооцогдоно'
                    : `Хадгалсан: ${termStatus.teachers} багш · ${termStatus.imported_lessons} цаг · ${termStatus.updated_at?.slice(0, 10)}`}
                </span>}
                {termStatus && !termStatus.uploaded && <span style={{ color: '#b45309', fontSize: 12 }}>Энэ улиралд хуваарь хадгалагдаагүй байна.</span>}
                {!termStatus && savedYear && <span style={{ color: '#64748b', fontSize: 12 }}>Хуваарийн төлөв шалгаж байна...</span>}
              </div>
            </div>
          );
        })}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
        <button type="button" onClick={() => setDraft((current) => ({ ...current, terms: [...current.terms, {
          id: crypto.randomUUID(), name: `Улирал ${current.terms.length + 1}`, start_date: current.start_date,
          end_date: current.start_date, grades: [], modality: 'in_person',
        }] }))} style={buttonStyle('#475569')}>Улирал нэмэх</button>
        <button type="button" onClick={() => void saveYear()} disabled={savingYear || deletingYear} style={buttonStyle('#2563eb')}>
          {savingYear ? 'Хадгалж байна...' : `${savedYear ? 'Өөрчлөлт' : 'Хичээлийн жил'} хадгалах`}
        </button>
      </div>
      <small style={{ display: 'block', marginTop: 8, color: '#64748b' }}>
        Хугацаа хоорондын хүүхдийн амралтад цаг тооцохгүй. Улирлын огноо давхардахгүй байх ёстой. Тэгш/сондгой мөчлөг хичээлийн жилийн эхний долоо хоногийг сондгойгоос эхлэн завсарлагаар таслахгүй үргэлжилнэ.
      </small>
    </section>
  );
}
