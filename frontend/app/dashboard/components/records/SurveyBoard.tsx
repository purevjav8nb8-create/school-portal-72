'use client';

import { FormEvent, useEffect, useState } from 'react';
import { backendBaseUrl, fetchWithAuth } from '../../../../lib/backendApi';
import { supabase } from '../../../../lib/supabaseClient';
import { DASHBOARD_DATA_CHANGED_EVENT } from '../../../../lib/dashboardDataCache';
import SurveyComposer from './SurveyComposer';
import SurveyAnswerDialog from './SurveyAnswerDialog';
import SurveyResponsesDialog from './SurveyResponsesDialog';
import { Survey, SurveyAnswer, SurveyQuestion } from './surveyTypes';
import { formatTeacherName } from '../../utils/teacherName';

function localDateTime(value: Date) {
  return new Date(value.getTime() - value.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export default function SurveyBoard({
  allowedUnits,
  unreadNotificationKeys = new Set(),
  onSurveyViewed,
}: {
  allowedUnits?: string[];
  unreadNotificationKeys?: ReadonlySet<string>;
  onSurveyViewed?: (id: string) => void;
}) {
  const [surveys, setSurveys] = useState<Survey[]>([]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [questions, setQuestions] = useState<SurveyQuestion[]>([{ text: '', type: 'single_choice', options: ['', ''] }]);
  const [targetUnits, setTargetUnits] = useState<string[]>([]);
  const [startsAt, setStartsAt] = useState(() => localDateTime(new Date()));
  const [endsAt, setEndsAt] = useState(() => {
    const end = new Date();
    end.setDate(end.getDate() + 7);
    return localDateTime(end);
  });
  const [message, setMessage] = useState('');
  const [selectedSurveyId, setSelectedSurveyId] = useState<string>();
  const [answerDrafts, setAnswerDrafts] = useState<Record<string, SurveyAnswer>>({});
  const [savingSurvey, setSavingSurvey] = useState(false);
  const [downloadingSurveyId, setDownloadingSurveyId] = useState<string>();
  const [deletingSurveyId, setDeletingSurveyId] = useState<string>();
  const [surveyUploadResetKey, setSurveyUploadResetKey] = useState(0);

  const request = async (path: string, method = 'GET', body?: object) => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) throw new Error('Дахин нэвтэрнэ үү.');
    const response = await fetchWithAuth(`${backendBaseUrl}${path}`, {
      method,
      headers: { Authorization: `Bearer ${session.access_token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.detail ?? 'Судалгааны хүсэлт амжилтгүй боллоо.');
    return result;
  };

  const load = async () => {
    try {
      setSurveys(await request('/api/teachers/surveys') as Survey[]);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Судалгаа уншигдсангүй.');
    }
  };
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === 'visible') void load();
    };
    void refresh();
    window.addEventListener(DASHBOARD_DATA_CHANGED_EVENT, refresh);
    return () => window.removeEventListener(DASHBOARD_DATA_CHANGED_EVENT, refresh);
  }, []);

  const create = async (event: FormEvent<HTMLFormElement>, close: () => void) => {
    event.preventDefault();
    try {
      if (targetUnits.length === 0) throw new Error('“Бүгд” эсвэл дор хаяж нэг нэгж сонгоно уу.');
      if (new Date(endsAt) <= new Date(startsAt)) throw new Error('Дуусах хугацаа эхлэх хугацаанаас хойш байх ёстой.');
      await request('/api/teachers/surveys', 'POST', {
        title, description, questions, target_units: targetUnits,
        starts_at: new Date(startsAt).toISOString(), ends_at: new Date(endsAt).toISOString(),
      });
      setTitle('');
      setDescription('');
      setQuestions([{ text: '', type: 'single_choice', options: ['', ''] }]);
      setSurveyUploadResetKey((current) => current + 1);
      setTargetUnits([]);
      setStartsAt(localDateTime(new Date()));
      const end = new Date();
      end.setDate(end.getDate() + 7);
      setEndsAt(localDateTime(end));
      await load();
      close();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Судалгаа үүссэнгүй.');
    }
  };

  const submitAnswers = async (survey: Survey, questionsToAnswer: SurveyQuestion[]) => {
    setSavingSurvey(true);
    try {
      const answers = questionsToAnswer.map((question, questionIndex) => ({
        question_index: questionIndex,
        option: answerDrafts[`${survey.id}:${questionIndex}`] ?? survey.responses?.[questionIndex] ?? (question.type === 'rating' ? '5' : ''),
      }));
      await request(`/api/teachers/surveys/${survey.id}/submit`, 'POST', { answers });
      setSurveys((current) => current.map((item) => item.id === survey.id
        ? { ...item, responses: Object.fromEntries(answers.map((answer) => [answer.question_index, answer.option])) }
        : item));
      setMessage('');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Хариулт хадгалагдсангүй.');
    } finally {
      setSavingSurvey(false);
    }
  };

  const downloadAnswers = async (survey: Survey) => {
    setDownloadingSurveyId(survey.id);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error('Дахин нэвтэрнэ үү.');
      const response = await fetchWithAuth(`${backendBaseUrl}/api/teachers/surveys/${survey.id}/export`, {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (!response.ok) throw new Error((await response.json()).detail ?? 'Excel файл татаж чадсангүй.');
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download = `${survey.title.replace(/[^\w\u0400-\u04FF-]+/g, '_')}-хариулт.xlsx`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Excel файл татаж чадсангүй.');
    } finally {
      setDownloadingSurveyId(undefined);
    }
  };

  const deleteSurvey = async (survey: Survey) => {
    if (!window.confirm(`“${survey.title}” судалгааг устгах уу?`)) return;
    setDeletingSurveyId(survey.id);
    try {
      await request(`/api/teachers/surveys/${survey.id}`, 'DELETE');
      setSurveys((current) => current.filter((item) => item.id !== survey.id));
      setSelectedSurveyId((current) => current === survey.id ? undefined : current);
      setMessage('Судалгаа устгагдлаа.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Судалгаа устгагдсангүй.');
    } finally {
      setDeletingSurveyId(undefined);
    }
  };

  const deleteButton = (survey: Survey) => survey.can_delete && <button
    type="button"
    disabled={deletingSurveyId === survey.id}
    onClick={() => void deleteSurvey(survey)}
    className="xstyle-9bd96d7940"
  >
    {deletingSurveyId === survey.id ? 'Устгаж байна...' : 'Устгах'}
  </button>;

  const selectedSurvey = surveys.find((survey) => survey.id === selectedSurveyId);
  return <section>
    <h2 className="xstyle-0a3bd04ed3">Судалгаа</h2>
    <SurveyComposer
      title={title} description={description} questions={questions} targetUnits={targetUnits} allowedUnits={allowedUnits}
      startsAt={startsAt} endsAt={endsAt} uploadResetKey={surveyUploadResetKey} setTitle={setTitle} setDescription={setDescription}
      setQuestions={setQuestions} setTargetUnits={setTargetUnits} setStartsAt={setStartsAt}
      setEndsAt={setEndsAt} onSubmit={create}
    />
    {message && <p role="alert" className="xstyle-e1799de988">{message}</p>}
    {surveys.length === 0 ? <p>Одоогоор судалгаа алга.</p> : <div className="xstyle-e6f2bea738">{surveys.map((survey) => {
      const notificationIds = [survey.id, ...(survey.response_ids ?? []).map((userId) => `${survey.id}:${userId}`)];
      const isUnread = notificationIds.some((id) => unreadNotificationKeys.has(`Судалгаа:${id}`));
      const markSurveyViewed = () => notificationIds.forEach((id) => onSurveyViewed?.(id));
      return survey.can_view_results ? (
      <article key={survey.id} className="xstyle-c981b4ebd1" style={{ "fontWeight": (isUnread ? 600 : 400) }}>
        <div className="xstyle-64410c2ce8">
          <button type="button" onClick={() => { markSurveyViewed(); setSelectedSurveyId(survey.id); }} className="xstyle-dabe0c468f" style={{ "fontWeight": (isUnread ? 700 : 400) }}>
            {survey.title}
          </button>
          {survey.description && <p className="xstyle-7717698516">{survey.description}</p>}
          {survey.author && <span className="xstyle-726a333d6b">Оруулсан: {formatTeacherName(survey.author)}</span>}
          <button type="button" onClick={() => { markSurveyViewed(); setSelectedSurveyId(survey.id); }} className="xstyle-171da35cfd">{survey.response_ids?.length ?? 0} хариулт · Хариултыг харах →</button>
        </div>
        {deleteButton(survey)}
      </article>
    ) : <article key={survey.id} className="xstyle-e63da66734">
      <b style={{ "fontWeight": (isUnread ? 700 : 400) }}>{survey.title}</b><p className="xstyle-f52b53b6b3">{survey.description}</p>
      {survey.starts_at && survey.ends_at && <p className="xstyle-0ec482b1e9">Судалгаа авах хугацаа: {new Date(survey.starts_at).toLocaleString('mn-MN')} – {new Date(survey.ends_at).toLocaleString('mn-MN')}</p>}
      {survey.author && <p className="xstyle-692cf353e6">Оруулсан: {formatTeacherName(survey.author)}</p>}
      <div className="xstyle-39474f3fe2">
        <button type="button" onClick={() => { markSurveyViewed(); setSelectedSurveyId(survey.id); }} className="xstyle-aee8b2f8ec">
          {survey.responses && Object.keys(survey.responses).length >= (survey.questions?.length ?? 1) ? 'Бөглөсөн хариуг харах' : !survey.accepts_responses ? 'Судалгааны хугацаа дууссан' : Object.keys(survey.responses ?? {}).length > 0 ? 'Үргэлжлүүлэн бөглөх' : 'Судалгаа бөглөх'}
        </button>
        {deleteButton(survey)}
      </div>
    </article>;
    })}</div>}
    {selectedSurvey?.can_view_results && <SurveyResponsesDialog survey={selectedSurvey} downloading={downloadingSurveyId === selectedSurvey.id} onDownload={() => void downloadAnswers(selectedSurvey)} onClose={() => setSelectedSurveyId(undefined)} />}
    {selectedSurvey && !selectedSurvey.can_view_results && <SurveyAnswerDialog survey={selectedSurvey} drafts={answerDrafts} message={message} saving={savingSurvey} setDrafts={setAnswerDrafts} onSubmit={(item, questionsToAnswer) => void submitAnswers(item, questionsToAnswer)} onClose={() => setSelectedSurveyId(undefined)} />}
  </section>;
}
