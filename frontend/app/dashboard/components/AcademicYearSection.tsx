'use client';

import { Eye, Trash2 } from 'lucide-react';
import { gradeScopeText } from './academicScheduleUtils';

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
    <section className="xstyle-17e1e6d6bc">
      <h3 className="xstyle-3ed1818fa3">Хичээлийн жилийн бүтэц</h3>
      <div className="xstyle-dd71d73481">
        <label className="xstyle-1ae1933db9">Хадгалсан жил
          <select value={draft.academic_year} onChange={(event) => chooseYear(event.target.value)} className="xstyle-0ec04fdeaf">
            {yearChoices.map((year) => <option key={year} value={year}>{year}</option>)}
          </select>
        </label>
        <label className="xstyle-1ae1933db9">Шинэ жилийн эхлэх он
          <input type="number" min={1900} max={2199} value={yearText} onChange={(event) => setYearText(event.target.value)} className="xstyle-0ec04fdeaf" />
        </label>
        <button type="button" disabled={loadingYears} onClick={createYear} className={["xstyle-7e73e2bfab", "xstyle-3840d1f88b"].filter(Boolean).join(' ')} >Жил шинээр үүсгэх</button>
        {savedYear && <button type="button" disabled={savingYear || deletingYear} onClick={() => void removeYear()}
          aria-label="Сонгосон жилийг устгах" title="Сонгосон жилийг устгах"
          className="xstyle-16e95453d1" style={{ "cursor": (savingYear || deletingYear ? 'not-allowed' : 'pointer'), "opacity": (savingYear || deletingYear ? 0.6 : 1) }}>
          <Trash2 size={17} aria-hidden="true" />
        </button>}
        {savedYear && <button type="button" disabled={downloading} onClick={() => void downloadTemplate()} className={["xstyle-63554219e9", "xstyle-3840d1f88b"].filter(Boolean).join(' ')} >
          {downloading ? 'Татаж байна...' : 'Загвар татах'}
        </button>}
      </div>
      <div className="xstyle-b019671567">
        <label className="xstyle-1ae1933db9">Хичээлийн жилийн эхлэх өдөр
          <input type="date" value={draft.start_date} onChange={(event) => setDraft((current) => ({ ...current, start_date: event.target.value }))} className="xstyle-0ec04fdeaf" />
        </label>
        <label className="xstyle-1ae1933db9">Хичээлийн жилийн дуусах өдөр
          <input type="date" value={draft.end_date} onChange={(event) => setDraft((current) => ({ ...current, end_date: event.target.value }))} className="xstyle-0ec04fdeaf" />
        </label>
      </div>
      <div className="xstyle-e1acfe4e78">
        {draft.terms.map((term, index) => {
          const termStatus = termStatuses[term.id];
          const hasOwnSchedule = termStatus?.uploaded && termStatus.source_term_id === term.id;
          return (
            <div key={term.id} className="xstyle-ee7336fb4f">
              <label className="xstyle-1ae1933db9">Улирлын нэр
                <input value={term.name} maxLength={120} onChange={(event) => updateTerm(term.id, { name: event.target.value })} className="xstyle-0ec04fdeaf" />
              </label>
              <label className="xstyle-1ae1933db9">Эхлэх өдөр
                <input type="date" value={term.start_date} onChange={(event) => updateTerm(term.id, { start_date: event.target.value })} className="xstyle-0ec04fdeaf" />
              </label>
              <label className="xstyle-1ae1933db9">Дуусах өдөр
                <input type="date" value={term.end_date} onChange={(event) => updateTerm(term.id, { end_date: event.target.value })} className="xstyle-0ec04fdeaf" />
              </label>
              <label className="xstyle-1ae1933db9">Хамрах анги
                <input value={scopeDraft[term.id] ?? gradeScopeText(term.grades)} placeholder="Бүх анги" onChange={(event) => updateTermGrades(term.id, event.target.value)} className="xstyle-0ec04fdeaf" />
              </label>
              <label className="xstyle-1ae1933db9">Сургалтын хэлбэр
                <select value={term.modality} onChange={(event) => updateTerm(term.id, { modality: event.target.value as typeof term.modality })} className="xstyle-0ec04fdeaf">
                  <option value="in_person">Танхим</option><option value="online">Цахим</option>
                </select>
              </label>
              <div className="xstyle-a968d08d4d">
                <div className="xstyle-dc55c765f2">
                  <label className={["xstyle-2fdc4062fe", "xstyle-c667717a26"].filter(Boolean).join(' ')} style={{ "cursor": (!savedYear || uploading ? 'not-allowed' : 'pointer'), "opacity": (!savedYear || uploading ? 0.6 : 1) }}>
                    {hasOwnSchedule ? 'Хуваарь шинэчлэх' : 'Хуваарь оруулах'}
                    <input type="file" accept=".xlsx" disabled={!savedYear || uploading} onChange={(event) => void uploadSchedule(event, term.id)} className="xstyle-22dff83b7a" />
                  </label>
                  {hasOwnSchedule && <button type="button" onClick={() => onPreview(term.id)} aria-label={`${term.name} хуваарийг харах`} title={`${term.name} хуваарийг харах`}
                    className="xstyle-68acdd82b3">
                    <Eye size={17} aria-hidden="true" />
                  </button>}
                  <button type="button" disabled={draft.terms.length <= 1} aria-label={`${term.name || `Улирал ${index + 1}`} хасах`} title={`${term.name || `Улирал ${index + 1}`} хасах`}
                    onClick={() => {
                      setDraft((current) => ({ ...current, terms: current.terms.filter((item) => item.id !== term.id) }));
                      setScopeDraft((current) => { const next = { ...current }; delete next[term.id]; return next; });
                      if (selectedTermId === term.id) setSelectedTermId(draft.terms.find((item) => item.id !== term.id)?.id ?? '');
                    }}
                    className="xstyle-be8be1f87f" style={{ "cursor": (draft.terms.length <= 1 ? 'not-allowed' : 'pointer'), "opacity": (draft.terms.length <= 1 ? 0.45 : 1) }}>
                    <Trash2 size={15} aria-hidden="true" />
                  </button>
                </div>
                {termStatus?.uploaded && <span className="xstyle-7d184321f5">
                  {termStatus.source_term_id && termStatus.source_term_id !== term.id
                    ? 'Өмнөх улирлын хуваариар тооцогдоно'
                    : `Хадгалсан: ${termStatus.teachers} багш · ${termStatus.imported_lessons} цаг · ${termStatus.updated_at?.slice(0, 10)}`}
                </span>}
                {termStatus && !termStatus.uploaded && <span className="xstyle-36519207bf">Энэ улиралд хуваарь хадгалагдаагүй байна.</span>}
                {!termStatus && savedYear && <span className="xstyle-726a333d6b">Хуваарийн төлөв шалгаж байна...</span>}
              </div>
            </div>
          );
        })}
      </div>
      <div className="xstyle-cd85689a46">
        <button type="button" onClick={() => setDraft((current) => ({ ...current, terms: [...current.terms, {
          id: crypto.randomUUID(), name: `Улирал ${current.terms.length + 1}`, start_date: current.start_date,
          end_date: current.start_date, grades: [], modality: 'in_person',
        }] }))} className={["xstyle-7e73e2bfab", "xstyle-3840d1f88b"].filter(Boolean).join(' ')} >Улирал нэмэх</button>
        <button type="button" onClick={() => void saveYear()} disabled={savingYear || deletingYear} className={["xstyle-7e73e2bfab", "xstyle-c667717a26"].filter(Boolean).join(' ')} >
          {savingYear ? 'Хадгалж байна...' : `${savedYear ? 'Өөрчлөлт' : 'Хичээлийн жил'} хадгалах`}
        </button>
      </div>
      <small className="xstyle-54499db524">
        Хугацаа хоорондын хүүхдийн амралтад цаг тооцохгүй. Улирлын огноо давхардахгүй байх ёстой. Тэгш/сондгой мөчлөг хичээлийн жилийн эхний долоо хоногийг сондгойгоос эхлэн завсарлагаар таслахгүй үргэлжилнэ.
      </small>
    </section>
  );
}
