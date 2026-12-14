'use client';

import { Dispatch, FormEvent, SetStateAction } from 'react';
import FloatingComposer from './FloatingComposer';
import { SurveyQuestion, SurveyQuestionType } from './surveyTypes';
import UnitTargetSelector from './UnitTargetSelector';
import LosslessCloudinaryUpload from '../../../../components/LosslessCloudinaryUpload';



export default function SurveyComposer({
  title, description, questions, targetUnits, startsAt, endsAt,
  allowedUnits, uploadResetKey, setTitle, setDescription, setQuestions, setTargetUnits, setStartsAt, setEndsAt, onSubmit,
}: {
  title: string;
  description: string;
  questions: SurveyQuestion[];
  targetUnits: string[];
  allowedUnits?: string[];
  uploadResetKey?: number;
  startsAt: string;
  endsAt: string;
  setTitle: Dispatch<SetStateAction<string>>;
  setDescription: Dispatch<SetStateAction<string>>;
  setQuestions: Dispatch<SetStateAction<SurveyQuestion[]>>;
  setTargetUnits: Dispatch<SetStateAction<string[]>>;
  setStartsAt: Dispatch<SetStateAction<string>>;
  setEndsAt: Dispatch<SetStateAction<string>>;
  onSubmit: (event: FormEvent<HTMLFormElement>, close: () => void) => void;
}) {
  return <FloatingComposer title="Судалгаа үүсгэх" label="Судалгаа үүсгэх">{(close) => <form onSubmit={(event) => onSubmit(event, close)} className="xstyle-527b1a1e27">
    <label className="xstyle-52939dd7b9">Судалгааны нэр
      <input required value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Судалгааны нэр" className="xstyle-f0e3fe7b63" />
    </label>
    <textarea value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Тайлбар" className="xstyle-f0e3fe7b63" />
    <div className="xstyle-033ca93939">
      <label className="xstyle-52939dd7b9">Эхлэх хугацаа<input required type="datetime-local" value={startsAt} onChange={(event) => setStartsAt(event.target.value)} className="xstyle-f0e3fe7b63" /></label>
      <label className="xstyle-52939dd7b9">Дуусах хугацаа<input required type="datetime-local" min={startsAt} value={endsAt} onChange={(event) => setEndsAt(event.target.value)} className="xstyle-f0e3fe7b63" /></label>
    </div>
    {questions.map((question, questionIndex) => <fieldset key={`question-${questionIndex}`} className="xstyle-9efb96142e">
      <legend>Асуулт {questionIndex + 1}</legend>
      <label className="xstyle-52939dd7b9">Асуулт<input required value={question.text} onChange={(event) => setQuestions((current) => current.map((item, index) => index === questionIndex ? { ...item, text: event.target.value } : item))} placeholder={`Асуулт ${questionIndex + 1}`} className="xstyle-f0e3fe7b63" /></label>
      <LosslessCloudinaryUpload
        label="Асуултын зураг (заавал биш)"
        formats={['png', 'jpg', 'jpeg', 'webp']}
        resetKey={`${uploadResetKey ?? 0}-${questionIndex}`}
        onUploaded={(file) => setQuestions((current) => current.map((item, index) => index === questionIndex ? { ...item, image_url: file.url } : item))}
        onRemoved={() => setQuestions((current) => current.map((item, index) => index === questionIndex ? { ...item, image_url: undefined } : item))}
      />
      {question.image_url && <img src={question.image_url} alt={`${question.text} асуултын зураг`} style={{ display: 'block', maxWidth: '100%', maxHeight: 180, objectFit: 'contain', borderRadius: 8 }} />}
      <select value={question.type} onChange={(event) => setQuestions((current) => current.map((item, index) => index === questionIndex ? { ...item, type: event.target.value as SurveyQuestionType, options: ['single_choice', 'multiple_choice'].includes(event.target.value) ? (item.options.length ? item.options : ['', '']) : [] } : item))} className="xstyle-f0e3fe7b63">
        <option value="single_choice">Нэг сонголт</option><option value="multiple_choice">Олон сонголт</option><option value="short_text">Богино текст</option><option value="rating">0–10 үнэлгээ</option>
      </select>
      {['single_choice', 'multiple_choice'].includes(question.type) && <>
        {question.options.map((option, optionIndex) => <label key={optionIndex} className="xstyle-52939dd7b9">Сонголт {optionIndex + 1}
          <input required value={option} onChange={(event) => setQuestions((current) => current.map((item, index) => index === questionIndex ? { ...item, options: item.options.map((value, choiceIndex) => choiceIndex === optionIndex ? event.target.value : value) } : item))} placeholder={`Сонголт ${optionIndex + 1}`} className="xstyle-f0e3fe7b63" />
        </label>)}
        <button type="button" onClick={() => setQuestions((current) => current.map((item, index) => index === questionIndex ? { ...item, options: [...item.options, ''] } : item))}>+ Сонголт нэмэх</button>
      </>}
    </fieldset>)}
    <button type="button" onClick={() => setQuestions((current) => [...current, { text: '', type: 'single_choice', options: ['', ''] }])}>+ Асуулт нэмэх</button>
    <UnitTargetSelector selectedUnits={targetUnits} setSelectedUnits={setTargetUnits} label="Судалгаа авах нэгж" allowedUnits={allowedUnits} />
    <button type="submit">Судалгаа нийтлэх</button>
  </form>}</FloatingComposer>;
}
