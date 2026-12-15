'use client';

import { FormEvent, useEffect, useState } from 'react';
import FileAttachmentActions from './FileAttachmentActions';
import { formatTeacherName } from '../../utils/teacherName';
import { AdminProgramPlan, getProgramPlanDocuments, SubmittedPlanRecord } from './adminReviewTypes';
import { reviewPlanNotificationId } from '../../hooks/notificationData';
import ProgramPlanWorkbookPreview, { ProgramPlanWorkbookThumbnail } from './ProgramPlanWorkbookPreview';

interface Props {
  records: SubmittedPlanRecord[];
  reviewingPlan: string;
  geminiCheckingPlan: string;
  onReview: (userId: string, planId: string, approved: boolean) => void;
  onReturn: (userId: string, planId: string, reason: string) => Promise<boolean>;
  onGeminiReview: (userId: string, planId: string) => void;
  onDelete: (userId: string, planId: string) => void;
  allowDelete?: boolean;
  unreadNotificationKeys?: ReadonlySet<string>;
  onPlanViewed?: (userId: string, submittedAt: string) => void;
}

export default function PlanReviewList({
  records,
  reviewingPlan,
  geminiCheckingPlan,
  onReview,
  onReturn,
  onGeminiReview,
  onDelete,
  allowDelete = true,
  unreadNotificationKeys = new Set(),
  onPlanViewed,
}: Props) {
  const [activeTab, setActiveTab] = useState<'plans' | 'curriculum' | 'approved-plans' | 'approved-curriculum'>(() => {
    if (typeof window === 'undefined') return 'plans';
    const tab = new URLSearchParams(window.location.search).get('tab');
    const savedTab = window.sessionStorage.getItem('plan-review-active-tab');
    const initialTab = tab || savedTab;
    return initialTab === 'curriculum'
      || initialTab === 'approved-plans'
      || initialTab === 'approved-curriculum'
      ? initialTab
      : initialTab === 'approved' ? 'approved-plans' : 'plans';
  });

  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get('tab') !== activeTab) {
      url.searchParams.set('tab', activeTab);
      window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
    }
    window.sessionStorage.setItem('plan-review-active-tab', activeTab);
  }, [activeTab]);
  const [returnTarget, setReturnTarget] = useState<{ userId: string; planId: string; title: string } | null>(null);
  const [returnReason, setReturnReason] = useState('');
  const [returnError, setReturnError] = useState('');
  const [submittingReturn, setSubmittingReturn] = useState(false);
  const [workbookPreview, setWorkbookPreview] = useState<{ userId: string; planId: string } | null>(null);
  const submittedAt = (record: SubmittedPlanRecord) => {
    const timestamp = Date.parse(record.program_plan.submittedAt);
    return Number.isFinite(timestamp) ? timestamp : 0;
  };
  const sortRecords = (items: SubmittedPlanRecord[]) => [...items].sort((left, right) =>
    submittedAt(right) - submittedAt(left),
  );
  const pendingPlanRecords = sortRecords(records.filter(({ program_plan }) =>
    program_plan.record_type !== 'curriculum' && !program_plan.approved,
  ));
  const allCurriculumRecords = sortRecords(records.filter(({ program_plan }) => program_plan.record_type === 'curriculum'));
  const pendingCurriculumRecords = allCurriculumRecords.filter(({ program_plan }) => !program_plan.approved);
  const approvedPlanRecords = sortRecords(records.filter(({ program_plan }) =>
    program_plan.record_type !== 'curriculum' && program_plan.approved,
  ));
  const approvedCurriculumRecords = sortRecords(records.filter(({ program_plan }) =>
    program_plan.record_type === 'curriculum' && program_plan.approved,
  ));
  const unitRecords = allCurriculumRecords.filter(({ program_plan }) => program_plan.curriculum_type === 'unit');
  const pendingLessonRecords = pendingCurriculumRecords.filter(({ program_plan }) => program_plan.curriculum_type === 'lesson');
  const curriculumGroups = unitRecords.map((unit) => {
    const children = pendingLessonRecords.filter((lesson) =>
      lesson.user_id === unit.user_id && lesson.program_plan.unit_plan_id === unit.program_plan.id,
    );
    const pendingItems = [...(unit.program_plan.approved ? [] : [unit]), ...children];
    return {
      unit,
      children,
      latestPendingSubmission: Math.max(0, ...pendingItems.map(submittedAt)),
    };
  }).filter(({ unit, children }) => !unit.program_plan.approved || children.length > 0)
    .sort((left, right) => right.latestPendingSubmission - left.latestPendingSubmission);
  const orphanLessons = pendingLessonRecords.filter((lesson) => !unitRecords.some((unit) =>
    unit.user_id === lesson.user_id && unit.program_plan.id === lesson.program_plan.unit_plan_id,
  ));

  const submitReturn = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!returnTarget || !returnReason.trim()) {
      setReturnError('Буцаах шалтгаанаа бичнэ үү.');
      return;
    }
    setSubmittingReturn(true);
    setReturnError('');
    try {
      const returned = await onReturn(returnTarget.userId, returnTarget.planId, returnReason.trim());
      if (returned) {
        setReturnTarget(null);
        setReturnReason('');
      }
    } finally {
      setSubmittingReturn(false);
    }
  };

  const renderPlan = (record: SubmittedPlanRecord, showCurriculumName = true) => {
    const plan = record.program_plan;
    const documents = getProgramPlanDocuments(plan);
    const planKey = `${record.user_id}:${plan.id}`;
    const busy = reviewingPlan === planKey || geminiCheckingPlan === planKey;
    const checkingGemini = geminiCheckingPlan === planKey;
    const isCurriculum = plan.record_type === 'curriculum';
    const visibleNote = plan.note
      ?.split('\n')
      .map((line) => line.trim())
      .filter((line) => line && !/шинэчилсэн/iu.test(line))
      .join('\n');
    const isUnread = unreadNotificationKeys.has(`Хянах:${reviewPlanNotificationId(record.user_id, plan.submittedAt, plan.id)}`);
    const markViewed = () => onPlanViewed?.(record.user_id, plan.submittedAt);
    const geminiReviewStatus = <GeminiReviewStatus
      plan={plan}
      busy={busy}
      checkingGemini={checkingGemini}
      compact={plan.approved}
      onRecheck={() => { markViewed(); onGeminiReview(record.user_id, plan.id); }}
    />;
    const planActions = <PlanActions
      approved={plan.approved}
      returned={!!plan.returned}
      busy={busy}
      allowDelete={allowDelete}
      onReview={() => { markViewed(); onReview(record.user_id, plan.id, !plan.approved); }}
      onReturn={() => {
        markViewed();
        setReturnReason('');
        setReturnError('');
        setReturnTarget({
          userId: record.user_id,
          planId: plan.id,
          title: `${plan.curriculum_name ? `${plan.curriculum_name} · ` : ''}${plan.grade}-р анги · ${plan.subject}`,
        });
      }}
      onDelete={() => { markViewed(); onDelete(record.user_id, plan.id); }}
    />;
    return (
      <article
        key={`${record.user_id}:${plan.id}`}
        className={`xstyle-e3b89043e3 plan-review-card${plan.approved ? ' plan-review-card--approved' : ''}${isCurriculum ? ' plan-review-card--curriculum' : ''}`}
        style={{
          fontWeight: isUnread ? 600 : 400,
          ...(plan.approved && !isCurriculum ? {
            display: 'grid',
            gridTemplateColumns: '60px minmax(0, 1fr)',
            gridTemplateRows: 'auto auto',
          } : {}),
        }}
      >
        <div className="plan-review-file-column">
          <div className="xstyle-e415577905 plan-review-attachment">
            {documents[0] && <FileAttachmentActions
              attachment={{ name: documents[0].documentName, url: documents[0].documentUrl, file_type: 'document' }}
              inlinePreview
              showName={false}
              previewWidth={plan.approved ? 60 : 80}
              previewHeight={plan.approved ? 42 : 56}
              inlinePreviewContent={<ProgramPlanWorkbookThumbnail userId={record.user_id} planId={plan.id} />}
              onViewed={markViewed}
              onExcelPreview={() => setWorkbookPreview({ userId: record.user_id, planId: plan.id })}
            />}
            {documents.length > 1 && <details className="plan-review-extra-documents">
              <summary>+{documents.length - 1} PDF файл</summary>
              <div className="plan-review-extra-documents-list">
                {documents.slice(1).map((document) => <div key={document.documentUrl}>
                  <FileAttachmentActions
                    attachment={{ name: document.documentName, url: document.documentUrl, file_type: 'document' }}
                    onViewed={markViewed}
                  />
                </div>)}
              </div>
            </details>}
          </div>
        </div>
        <div
          className="xstyle-7ea2042b69 plan-review-card-content"
          style={plan.approved && !isCurriculum ? { gridColumn: 2, gridRow: 1 } : undefined}
        >
          {plan.approved && <div className="plan-review-card-heading">
            <small className="plan-review-type-label">
              {plan.record_type === 'curriculum'
                ? plan.curriculum_type === 'lesson' ? 'Ээлжит хөтөлбөр' : 'Нэгж хөтөлбөр'
                : 'Төлөвлөгөө'}
            </small>
            {showCurriculumName && plan.curriculum_name && <h4 className="plan-review-curriculum-name" title={plan.curriculum_name}>{plan.curriculum_name}</h4>}
            {(plan.grade || plan.section || plan.subject) && <p
              className="xstyle-87ae564bc5 plan-review-grade-subject"
              title={`${plan.grade}-р анги ${plan.section} · ${plan.subject}`}
            >
              {plan.grade}-р анги {plan.section} · {plan.subject}
            </p>}
          </div>}
          <div style={{ minWidth: 0 }}>
            {!plan.approved && <>
              <small className="plan-review-type-label">
                {plan.record_type === 'curriculum'
                  ? plan.curriculum_type === 'lesson' ? 'Ээлжит хөтөлбөр' : 'Нэгж хөтөлбөр'
                  : 'Төлөвлөгөө'}
              </small>
              {showCurriculumName && plan.curriculum_name && <h4 className="plan-review-curriculum-name" title={plan.curriculum_name}>{plan.curriculum_name}</h4>}
            </>}
            {!plan.approved && (plan.grade || plan.section || plan.subject) && <p
              className="xstyle-87ae564bc5 plan-review-grade-subject"
              title={`${plan.grade}-р анги ${plan.section} · ${plan.subject}`}
            >
              {plan.grade}-р анги {plan.section} · {plan.subject}
            </p>}
            <div className="plan-review-name-row">
              <h3 className="xstyle-28dfe51835 plan-review-teacher-name" style={{ fontWeight: isUnread ? 700 : 400 }}>{formatTeacherName(record.teacher.name)}</h3>
              {plan.approved && geminiReviewStatus}
            </div>
            {visibleNote && <p className="xstyle-7633d447d5">{visibleNote}</p>}
            {plan.returned || plan.review_status === 'returned' ? <strong className="xstyle-e1799de988">Засуулахаар буцаасан</strong> : null}
            {!isCurriculum && !plan.approved && planActions}
            <SubmittedCredentials record={record} onViewed={markViewed} />
          </div>
          {!plan.approved && geminiReviewStatus && <div className="plan-review-ai-panel">{geminiReviewStatus}</div>}
        </div>
        {(isCurriculum || plan.approved) && <div
          className="plan-review-curriculum-actions"
          style={plan.approved && !isCurriculum ? {
            gridColumn: '1 / -1',
            gridRow: 2,
            display: 'flex',
            justifyContent: 'center',
            width: '100%',
          } : undefined}
        >
          {planActions}
        </div>}
      </article>
    );
  };

  return (
    <>
      <div className="program-plan-review-tabs" role="tablist" aria-label="Материалын төрөл">
        <button type="button" role="tab" aria-selected={activeTab === 'plans'} onClick={() => setActiveTab('plans')}>
          Төлөвлөгөө <span>{pendingPlanRecords.length}</span>
        </button>
        <button type="button" role="tab" aria-selected={activeTab === 'curriculum'} onClick={() => setActiveTab('curriculum')}>
          Хөтөлбөр <span>{pendingCurriculumRecords.length}</span>
        </button>
        <button type="button" role="tab" aria-selected={activeTab === 'approved-plans'} onClick={() => setActiveTab('approved-plans')}>
          Батлагдсан төлөвлөгөө <span>{approvedPlanRecords.length}</span>
        </button>
        <button type="button" role="tab" aria-selected={activeTab === 'approved-curriculum'} onClick={() => setActiveTab('approved-curriculum')}>
          Батлагдсан хөтөлбөр <span>{approvedCurriculumRecords.length}</span>
        </button>
      </div>
      {activeTab === 'plans'
        ? pendingPlanRecords.length
          ? <div className="xstyle-527b1a1e27">{pendingPlanRecords.map((record) => renderPlan(record))}</div>
          : <p>Хянах төлөвлөгөө алга байна.</p>
        : activeTab === 'curriculum'
          ? curriculumGroups.length || orphanLessons.length
            ? <div className="program-plan-curriculum-tree">
              {curriculumGroups.map(({ unit, children }) => {
                const unitKey = `${unit.user_id}:${unit.program_plan.id}`;
                const allChildren = allCurriculumRecords.filter((lesson) =>
                  lesson.user_id === unit.user_id
                  && lesson.program_plan.curriculum_type === 'lesson'
                  && lesson.program_plan.unit_plan_id === unit.program_plan.id,
                );
                return <section key={unitKey} className={`program-plan-unit-group${unit.program_plan.approved ? ' program-plan-unit-group--approved' : ''}`}>
                  <div className="program-plan-unit-heading">
                    <strong>{unit.program_plan.curriculum_name || 'Нэргүй нэгж'}</strong>
                    <span>{allChildren.length} ээлжит{children.length ? ` · ${children.length} хянах` : ''}</span>
                  </div>
                  {!unit.program_plan.approved && renderPlan(unit, false)}
                  {!!children.length && <div className="program-plan-unit-lessons">{children.map((record) => renderPlan(record))}</div>}
                </section>;
              })}
              {!!orphanLessons.length && <section className="program-plan-unit-group">
                <div className="program-plan-unit-heading"><strong>Нэгж сонгоогүй хуучин ээлжитүүд</strong></div>
                <div className="program-plan-unit-lessons">{orphanLessons.map((record) => renderPlan(record))}</div>
              </section>}
            </div>
            : <p>Хянах хөтөлбөр алга байна.</p>
          : activeTab === 'approved-plans'
            ? approvedPlanRecords.length
              ? <div className="program-plan-approved-grid">{approvedPlanRecords.map((record) => renderPlan(record))}</div>
              : <p>Батлагдсан төлөвлөгөө алга байна.</p>
            : approvedCurriculumRecords.length
              ? <div className="program-plan-approved-grid">{approvedCurriculumRecords.map((record) => renderPlan(record))}</div>
              : <p>Батлагдсан хөтөлбөр алга байна.</p>}
      {workbookPreview && <ProgramPlanWorkbookPreview
        userId={workbookPreview.userId}
        planId={workbookPreview.planId}
        onClose={() => setWorkbookPreview(null)}
      />}
      {returnTarget && <div
        role="presentation"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget && !submittingReturn) setReturnTarget(null);
        }}
        style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(15, 23, 42, .55)', display: 'grid', placeItems: 'center', padding: 16 }}
      >
        <form
          role="dialog"
          aria-modal="true"
          aria-labelledby="return-plan-title"
          onSubmit={(event) => void submitReturn(event)}
          style={{ background: '#fff', borderRadius: 12, padding: 24, width: 'min(520px, 100%)', boxShadow: '0 20px 50px rgba(0,0,0,.25)' }}
        >
          <h3 id="return-plan-title" style={{ marginTop: 0 }}>Төлөвлөгөөг буцаах</h3>
          <p>{returnTarget.title} · Багшид харагдах шалтгааныг бичнэ үү.</p>
          <textarea
            autoFocus
            required
            maxLength={2000}
            rows={5}
            value={returnReason}
            onChange={(event) => setReturnReason(event.target.value)}
            placeholder="Буцаах шалтгаан"
            style={{ boxSizing: 'border-box', width: '100%', padding: 12, border: '1px solid #cbd5e1', borderRadius: 8, resize: 'vertical' }}
          />
          {returnError && <p role="alert" style={{ color: '#b91c1c' }}>{returnError}</p>}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
            <button type="button" disabled={submittingReturn} onClick={() => setReturnTarget(null)}>Болих</button>
            <button type="submit" disabled={submittingReturn || !returnReason.trim()}>
              {submittingReturn ? 'Буцааж байна...' : 'Буцаах'}
            </button>
          </div>
        </form>
      </div>}
    </>
  );
}

function GeminiReviewStatus({
  plan,
  busy,
  checkingGemini,
  compact = false,
  onRecheck,
}: {
  plan: AdminProgramPlan;
  busy: boolean;
  checkingGemini: boolean;
  compact?: boolean;
  onRecheck: () => void;
}) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const review = plan.gemini_review;
  const statuses = {
    pending: { label: 'AI шалгаж байна', color: '#64748b' },
    aligned: { label: 'Нийцнэ', color: '#15803d' },
    partially_aligned: { label: 'Нийцэхгүй · зарим хэсэг нийцсэн', color: '#d97706' },
    misaligned: { label: 'Нийцэхгүй', color: '#dc2626' },
    needs_review: { label: 'Нотолгоо дутуу · менежер нягтална', color: '#d97706' },
    failed: { label: 'AI шалгаж чадсангүй; гараар хянана', color: '#64748b' },
    unconfigured: { label: 'AI тохиргоо хийгдээгүй', color: '#64748b' },
    no_objectives: { label: 'Хуучин шалгалтын төлөв · дахин шалгах шаардлагатай', color: '#d97706' },
    disabled: { label: 'AI шалгалт идэвхгүй', color: '#64748b' },
  } as const;
  const status = review ? statuses[review.status] : null;
  const hasDetails = !!review?.summary || !!review?.evidence?.length;
  const failureMessages: Record<string, string> = {
    document_unreadable: 'Файлаас унших текст олдсонгүй. Тексттэй PDF эсвэл XLSX эсэхийг шалгана уу.',
    provider_error: 'Gemini үйлчилгээтэй холбогдож чадсангүй. Дахин оролдоно уу.',
    invalid_response: 'Gemini хариу боловсруулах боломжгүй форматтай ирлээ.',
    http_400: 'Gemini хүсэлтийг хүлээн авсангүй. Доорх техникийн тайлбарыг шалгана уу.',
    location_unsupported: 'Gemini хүсэлтийн байршил эсвэл Google акаунтын бүсийг зөвшөөрөхгүй байна. Монгол болон Singapore дэмжигддэг ч API key-ийн Google AI Studio project/account тохиргоо, API restriction-ийг шалгана уу. Дахин оролдохоос өмнө тохиргоогоо засах эсвэл Google Cloud Gemini Enterprise Agent Platform ашиглана уу.',
    http_401: 'Gemini API түлхүүр хүчингүй байна.',
    http_403: 'Gemini API түлхүүрт хүсэлт хийх эрх эсвэл quota алга.',
    http_404: 'Тохируулсан Gemini загвар олдсонгүй. Шинэчилсэн загвараар дахин шалгана уу.',
    http_429: 'Gemini API quota хүрсэн байна. Хэсэг хүлээгээд дахин оролдоно уу.',
    service_503: 'Серверийн Gemini тохиргоог шалгах шаардлагатай.',
  };
  const failureMessage = review?.status === 'failed'
    ? failureMessages[review.error_code ?? ''] ?? (review.error_code ? `Алдааны код: ${review.error_code}` : 'Алдааны дэлгэрэнгүй мэдээлэл хадгалагдаагүй.')
    : '';
  if (compact) {
    return (
      <div className="plan-review-ai-compact">
        <strong
          className="plan-review-ai-compact-status"
          style={{ color: status?.color ?? '#64748b' }}
        >
          {status?.label ?? 'AI шалгалт хийгдээгүй'}
        </strong>
        {!plan.approved && <button
          type="button"
          disabled={busy}
          onClick={onRecheck}
          className="plan-review-ai-compact-recheck"
        >
          {checkingGemini ? 'Gemini-д илгээж байна...' : 'Gemini-р шалгах'}
        </button>}
        {hasDetails && <button
          type="button"
          className="plan-review-ai-compact-details"
          onClick={() => setDetailsOpen(true)}
        >
          Дэлгэрэнгүй...
        </button>}
        {review && detailsOpen && <div role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setDetailsOpen(false); }} className="plan-review-ai-modal">
          <section role="dialog" aria-modal="true" aria-labelledby={`ai-review-${plan.id}`} className="plan-review-ai-dialog">
            <header className="plan-review-ai-dialog-header">
              <div>
                <h3 id={`ai-review-${plan.id}`}>AI нийцлийн дэлгэрэнгүй</h3>
                <strong style={{ color: status?.color ?? '#64748b' }}>{status?.label}</strong>
              </div>
              <button type="button" aria-label="Хаах" onClick={() => setDetailsOpen(false)}>Хаах</button>
            </header>
            {review.summary && <p className="plan-review-ai-summary-text">{review.summary}</p>}
            {!!review.evidence?.length && <div>
              <h4>Үндэслэл, нотолгоо</h4>
              <ul>{review.evidence.map((item, index) => <li key={`${index}:${item}`}>{item}</li>)}</ul>
            </div>}
            {typeof review.confidence === 'number' && <small>AI үнэлгээ: {Math.round(review.confidence * 100)}% · Баталгаатай үнэн зөвийн магадлал биш.</small>}
            <p><small>AI-ийн дүгнэлт нь зөвлөмж; эцсийн шийдвэрийг сургалтын менежер гаргана.</small></p>
          </section>
        </div>}
      </div>
    );
  }
  return (
    <>
      <section aria-label="AI нийцлийн шалгалт">
        <div className="plan-review-ai-heading">
          <strong>AI нийцлийн шалгалт</strong>
          <p style={{ color: status?.color ?? '#64748b', fontWeight: 700 }}>
            {status?.label ?? 'AI шалгалт хийгдээгүй'}
          </p>
          {!plan.approved && <button
            type="button"
            disabled={busy}
            onClick={onRecheck}
            className="xstyle-d1803029a8 plan-review-ai-recheck"
            style={{ background: busy ? '#cbd5e1' : '#0f766e', cursor: busy ? 'not-allowed' : 'pointer' }}
          >
            {checkingGemini ? 'Gemini-д илгээж байна...' : 'Gemini-р шалгах'}
          </button>}
        </div>
        {failureMessage && <small role="status" style={{ display: 'block', color: '#b91c1c', marginBottom: 6 }}>{failureMessage}</small>}
        {review?.error_detail && <small role="status" style={{ display: 'block', color: '#64748b', marginBottom: 6 }}>Gemini-н хариу: {review.error_detail}</small>}
        {review?.summary && <p className="plan-review-ai-summary">{review.summary}</p>}
        {hasDetails && <div className="plan-review-ai-footer">
          <button type="button" onClick={() => setDetailsOpen(true)} style={{ color: '#1d4ed8', textDecoration: 'underline', background: 'none', border: 0, padding: 0, cursor: 'pointer' }}>Дэлгэрэнгүй...</button>
        </div>}
      </section>
      {review && detailsOpen && <div role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setDetailsOpen(false); }} style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(15, 23, 42, .55)', display: 'grid', placeItems: 'center', padding: 16 }}>
        <section role="dialog" aria-modal="true" aria-labelledby={`ai-review-${plan.id}`} style={{ background: '#fff', borderRadius: 12, padding: 24, width: 'min(720px, 100%)', maxHeight: '85vh', overflowY: 'auto', boxShadow: '0 20px 50px rgba(0,0,0,.25)' }}>
          <header style={{ display: 'flex', justifyContent: 'space-between', gap: 16, alignItems: 'start' }}>
            <div>
              <h3 id={`ai-review-${plan.id}`} style={{ margin: '0 0 8px' }}>AI нийцлийн дэлгэрэнгүй</h3>
              <strong style={{ color: status?.color ?? '#64748b' }}>{status?.label}</strong>
            </div>
            <button type="button" aria-label="Хаах" onClick={() => setDetailsOpen(false)}>Хаах</button>
          </header>
          {review.summary && <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{review.summary}</p>}
          {!!review.evidence?.length && <div>
            <h4>Үндэслэл, нотолгоо</h4>
            <ul>{review.evidence.map((item, index) => <li key={`${index}:${item}`} style={{ marginBottom: 8 }}>{item}</li>)}</ul>
          </div>}
          {typeof review.confidence === 'number' && <small>AI үнэлгээ: {Math.round(review.confidence * 100)}% · Баталгаатай үнэн зөвийн магадлал биш.</small>}
          <p><small>AI-ийн дүгнэлт нь зөвлөмж; эцсийн шийдвэрийг сургалтын менежер гаргана.</small></p>
        </section>
      </div>}
    </>
  );
}

function PlanActions({
  approved,
  returned,
  busy,
  allowDelete,
  onReview,
  onReturn,
  onDelete,
}: {
  approved: boolean;
  returned: boolean;
  busy: boolean;
  allowDelete: boolean;
  onReview: () => void;
  onReturn: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="xstyle-eb67b66367">
      {approved && <strong className="xstyle-44e9cdc483">Батлагдсан</strong>}
      <button type="button" disabled={busy} onClick={onReview} className="xstyle-d1803029a8" style={{ "background": (busy ? '#cbd5e1' : approved ? '#64748b' : '#15803d'), "cursor": (busy ? 'not-allowed' : 'pointer') }}>
        {busy ? 'Хадгалж байна...' : approved ? 'Баталгааг цуцлах' : 'Батлах'}
      </button>
      {!approved && !returned && <button type="button" disabled={busy} onClick={onReturn} className="xstyle-d1803029a8" style={{ "background": (busy ? '#cbd5e1' : '#d97706'), "cursor": (busy ? 'not-allowed' : 'pointer') }}>Багшид буцаах</button>}
      {allowDelete && <button type="button" disabled={busy} onClick={onDelete} className="xstyle-d1803029a8" style={{ "background": (busy ? '#cbd5e1' : '#dc2626'), "cursor": (busy ? 'not-allowed' : 'pointer') }}>Устгах</button>}
    </div>
  );
}

function SubmittedCredentials({ record, onViewed }: { record: SubmittedPlanRecord; onViewed: () => void }) {
  const hasCredentials = record.awards.length > 0 || record.professional_degrees.length > 0;
  if (!hasCredentials) return null;

  return (
    <div className="xstyle-1cfa23dde4">
      <strong>Шагнал, мэргэжлийн зэрэг</strong>
      {record.awards.map((award) => (
        <div key={award.id} className="xstyle-beacff9113">
          <p className="xstyle-91ea84c463">Шагнал: {award.name}{award.certificate_number && ` · №${award.certificate_number}`} {award.organization && `· ${award.organization}`} {award.status === 'Хүсэлт' ? '· Хүсэлт' : null}</p>
          {award.justification && <p className="xstyle-91ea84c463">Үндэслэл: {award.justification}</p>}
          {award.certificate_url && <FileAttachmentActions attachment={{ name: 'Үнэмлэх PDF', url: award.certificate_url, file_type: 'document' }} onViewed={onViewed} />}
          {award.application_url && <FileAttachmentActions attachment={{ name: 'Анкет PDF', url: award.application_url, file_type: 'document' }} onViewed={onViewed} />}
          {award.meeting_minutes_url && <FileAttachmentActions attachment={{ name: 'Хамт олны хурлын протокол PDF', url: award.meeting_minutes_url, file_type: 'document' }} onViewed={onViewed} />}
          {award.reference_url && <FileAttachmentActions attachment={{ name: 'Тодорхойлолт PDF', url: award.reference_url, file_type: 'document' }} onViewed={onViewed} />}
        </div>
      ))}
      {record.professional_degrees.map((degree) => (
        <p key={degree.id} className="xstyle-beacff9113">
          Зэрэг: {degree.name}{degree.certificate_number && ` · №${degree.certificate_number}`} · {degree.status}
          {degree.certificate_url && <FileAttachmentActions attachment={{ name: 'Үнэмлэх PDF', url: degree.certificate_url, file_type: 'document' }} onViewed={onViewed} />}
        </p>
      ))}
    </div>
  );
}
