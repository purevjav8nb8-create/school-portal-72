'use client';

import { Dispatch, SetStateAction } from 'react';
import { Survey, SurveyAnswer, SurveyQuestion, normalizeQuestion } from './surveyTypes';

export default function SurveyAnswerDialog({
  survey,
  drafts,
  message,
  saving,
  setDrafts,
  onSubmit,
  onClose,
}: {
  survey: Survey;
  drafts: Record<string, SurveyAnswer>;
  message: string;
  saving: boolean;
  setDrafts: Dispatch<SetStateAction<Record<string, SurveyAnswer>>>;
  onSubmit: (survey: Survey, questions: SurveyQuestion[]) => void;
  onClose: () => void;
}) {
  const questions = survey.questions?.length ? survey.questions : [{ text: 'Асуулт 1', options: survey.options ?? [] }];
  const normalizedQuestions = questions.map((question) => normalizeQuestion(question, survey.options));
  const answeredCount = Object.keys(survey.responses ?? {}).length;
  const complete = answeredCount >= questions.length;
  const expiredIncomplete = !survey.accepts_responses && !complete;
  const hasMissingAnswers = normalizedQuestions.some((question, index) => {
    const value = drafts[`${survey.id}:${index}`] ?? survey.responses?.[index] ?? (question.type === 'rating' ? '5' : undefined);
    return value === undefined || value === '' || (Array.isArray(value) && value.length === 0);
  });

  return <div role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }} className="xstyle-d1656591a8">
    <section role="dialog" aria-modal="true" aria-label="Судалгаа бөглөх" className="xstyle-7ef24a2153">
      <div className="xstyle-c0eddf8818">
        <div><h3 className="xstyle-7c9528ae61">{survey.title}</h3><p className="xstyle-727c32c0b6">{survey.description}</p></div>
        <button type="button" onClick={onClose} className="xstyle-5fd4128b08">Буцах</button>
      </div>
      {normalizedQuestions.map((question, index) => {
        const key = `${survey.id}:${index}`;
        const savedAnswer = survey.responses?.[index];
        const answer = drafts[key] ?? savedAnswer ?? (question.type === 'rating' ? '5' : undefined);
        const alreadyAnswered = savedAnswer !== undefined;
        return <fieldset key={`${survey.id}-modal-${index}`} className="xstyle-394861eca4">
          <legend className="xstyle-80fb5c3a2f">{question.text} <span aria-label="Заавал хариулна" className="xstyle-90514cb3aa">*</span></legend>
          {question.image_url && <img src={question.image_url} alt={`${question.text} асуултын зураг`} style={{ display: 'block', maxWidth: '100%', maxHeight: 360, objectFit: 'contain', margin: '8px 0 16px', borderRadius: 8 }} />}
          {question.type === 'single_choice' && question.options.map((option) => <label key={option} className="xstyle-78c159488b">
            <input type="radio" name={`modal-${survey.id}-${index}`} checked={answer === option} disabled={alreadyAnswered} onChange={() => setDrafts((current) => ({ ...current, [key]: option }))} /> {option}
          </label>)}
          {question.type === 'multiple_choice' && question.options.map((option) => {
            const selected = Array.isArray(answer) ? answer : [];
            return <label key={option} className="xstyle-78c159488b">
              <input type="checkbox" checked={selected.includes(option)} disabled={alreadyAnswered} onChange={(event) => setDrafts((current) => ({ ...current, [key]: event.target.checked ? [...selected, option] : selected.filter((item) => item !== option) }))} /> {option}
            </label>;
          })}
          {question.type === 'short_text' && <input type="text" maxLength={1000} value={typeof answer === 'string' ? answer : ''} disabled={alreadyAnswered} onChange={(event) => setDrafts((current) => ({ ...current, [key]: event.target.value }))} placeholder="Хариултаа бичнэ үү" className="xstyle-f0e3fe7b63" />}
          {question.type === 'rating' && <div className="xstyle-471f90658e"><span>0</span><input type="range" min="0" max="10" step="1" value={typeof answer === 'string' ? answer : '5'} disabled={alreadyAnswered} onChange={(event) => setDrafts((current) => ({ ...current, [key]: event.target.value }))} className="xstyle-64410c2ce8" /><span>10</span><strong>{typeof answer === 'string' ? answer : '5'}</strong></div>}
        </fieldset>;
      })}
      {message && <p role="alert" className="xstyle-e1799de988">{message}</p>}
      <div className="xstyle-4c7706183f">
        <button type="button" disabled={saving || complete || expiredIncomplete || hasMissingAnswers} onClick={() => onSubmit(survey, normalizedQuestions)} className="xstyle-0904cb5d1f" style={{ "background": (saving ? '#94a3b8' : 'var(--school-primary)'), "cursor": (saving ? 'default' : 'pointer') }}>
          {saving ? 'Хадгалж байна...' : complete ? 'Хадгалсан' : 'Судалгаа хадгалах'}
        </button>
      </div>
    </section>
  </div>;
}
