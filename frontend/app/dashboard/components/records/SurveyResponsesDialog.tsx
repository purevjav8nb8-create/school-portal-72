'use client';

import { Survey, normalizeQuestion } from './surveyTypes';
import { formatTeacherName } from '../../utils/teacherName';

export default function SurveyResponsesDialog({
  survey,
  downloading,
  onDownload,
  onClose,
}: {
  survey: Survey;
  downloading: boolean;
  onDownload: () => void;
  onClose: () => void;
}) {
  const questions = survey.questions?.length ? survey.questions : [{ text: 'Асуулт 1', options: survey.options ?? [] }];
  return <div role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }} className="xstyle-d1656591a8">
    <section role="dialog" aria-modal="true" aria-label="Судалгааны хариулт" className="xstyle-5048d3be88">
      <div className="xstyle-60ebccd819">
        <div><h3 className="xstyle-7c9528ae61">{survey.title}</h3><p className="xstyle-727c32c0b6">{survey.description}</p></div>
        <div className="xstyle-65b28caa76">
          <button type="button" disabled={downloading} onClick={onDownload}>{downloading ? 'Татаж байна...' : 'Excel татах'}</button>
          <button type="button" onClick={onClose}>Буцах</button>
        </div>
      </div>
      <section>
        <strong>Хариултын нэгтгэл · {survey.response_ids?.length ?? 0} багш</strong>
        {!!survey.respondent_names?.length && <p className="xstyle-539011511c"><strong>Хариулсан багш:</strong> {survey.respondent_names.map(formatTeacherName).join(', ')}</p>}
        {questions.map((question, index) => {
          const normalized = normalizeQuestion(question, survey.options);
          const counts = survey.response_summary?.[index] ?? {};
          const values = normalized.type === 'rating' ? Array.from({ length: 11 }, (_, rating) => String(rating))
            : normalized.type === 'short_text' ? Object.keys(counts) : normalized.options;
          const max = Math.max(1, ...values.map((value) => counts[value] ?? 0));
          return <div key={`${survey.id}-summary-${index}`} className="xstyle-df0ab2d7a6">
            <strong>{normalized.text}</strong>
            {normalized.image_url && <img src={normalized.image_url} alt={`${normalized.text} асуултын зураг`} style={{ display: 'block', maxWidth: '100%', maxHeight: 240, objectFit: 'contain', marginTop: 8, borderRadius: 8 }} />}
            {values.length === 0 ? <p className="xstyle-cc2d59c8e9">Одоогоор хариулт алга.</p> : values.map((value) => <div key={value} className="xstyle-80d0a88fcf">
              <span className="xstyle-d4fd66dea8">{value}</span>
              <div role="img" aria-label={`${value}: ${counts[value] ?? 0}`} className="xstyle-6eb8fc98ca"><div className="xstyle-eb7802d5b0" style={{ "width": (`${((counts[value] ?? 0) / max) * 100}%`) }} /></div>
              <span>{counts[value] ?? 0}</span>
            </div>)}
          </div>;
        })}
      </section>
    </section>
  </div>;
}
