'use client';

import { FormEvent, useState } from 'react';
import LosslessCloudinaryUpload from '../../../../components/LosslessCloudinaryUpload';
import ClassFields from './ClassFields';
import FloatingComposer from './FloatingComposer';
import RecordFeedCard from './RecordFeedCard';

export type ProgramPlan = {
  id: string;
  documentUrl: string;
  documentName?: string;
  note: string;
  grade: number;
  section?: string;
  subject: string;
  approved: boolean;
  returned?: boolean;
  return_reason?: string;
  review_status?: 'pending' | 'returned' | 'approved';
  submittedAt: string;
  reviewedAt?: string;
  alignment_status?: 'aligned' | 'misaligned' | 'no_objectives' | 'unreadable' | 'disabled';
};

interface Props {
  programPlans: ProgramPlan[];
  unit: string;
  subjects: string[];
  busy: boolean;
  notificationUnread?: boolean;
  onSubmit: (documentUrl: string, documentName: string, note: string, grade: number, section: string, subject: string) => Promise<void>;
  onReplace: (planId: string, documentUrl: string, documentName: string, note: string, grade: number, section: string, subject: string) => Promise<void>;
  onDelete: (planId: string) => Promise<void>;
}

export default function ProgramPlanPanel({
  programPlans, unit, subjects, busy: operationBusy, notificationUnread = false, onSubmit, onReplace, onDelete,
}: Props) {
  const planSubjects = subjects.filter((item) => item !== 'Бага ангийн багш');
  const [documentUrl, setDocumentUrl] = useState('');
  const [documentName, setDocumentName] = useState('');
  const [note, setNote] = useState('');
  const [grade, setGrade] = useState(0);
  const [section, setSection] = useState('');
  const [subject, setSubject] = useState('');
  const [busy, setBusy] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [uploadResetKey, setUploadResetKey] = useState(0);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!documentUrl) {
      setUploadError('PDF эсвэл XLSX файл заавал хавсаргана.');
      return;
    }
    setUploadError('');
    setBusy(true);
    try {
      await onSubmit(documentUrl, documentName, note, grade, section, subject);
      setDocumentUrl('');
      setDocumentName('');
      setNote('');
      setUploadResetKey((current) => current + 1);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="xstyle-73e66a76d3">
      <header>
        <h2 className="xstyle-82e5101ad1">Хөтөлбөр, төлөвлөгөө</h2>
        <p className="xstyle-6498331997">Анги, хичээл тус бүрийн төлөвлөгөөг оруулж, баталгаажуулалтын төлөвөө эндээс харна.</p>
      </header>
      {programPlans.length === 0
        ? <p>Одоогоор хөтөлбөр, төлөвлөгөө оруулаагүй байна.</p>
        : <div className="xstyle-527b1a1e27">
          {[...programPlans].sort((a, b) => a.grade - b.grade || a.subject.localeCompare(b.subject, 'mn')).map((plan) => (
            <RecordFeedCard
              key={plan.id}
              label="Хөтөлбөр, төлөвлөгөө"
              title={`${plan.grade}-р анги${plan.section ? ` ${plan.section} бүлэг` : ''} · ${plan.subject}`}
              description={[
                plan.note,
                plan.returned || plan.review_status === 'returned'
                  ? `Буцаагдсан.${plan.return_reason ? ` Шалтгаан: ${plan.return_reason}` : ''} Материалаа засварлаад дахин илгээнэ үү.`
                  : '',
              ].filter(Boolean).join('\n')}
              date={plan.submittedAt}
              status={plan.approved ? 'Батлагдсан' : (plan.returned || plan.review_status === 'returned') ? 'Буцаагдсан' : 'Менежерээр хянагдаж байна'}
              attachments={plan.documentUrl ? [{ name: plan.documentName || 'Хөтөлбөр, төлөвлөгөө', url: plan.documentUrl, file_type: 'document' }] : []}
              unread={notificationUnread && (plan.returned || plan.review_status === 'returned')}
              action={<>
                <FloatingComposer
                  title="Засварласан төлөвлөгөө илгээх"
                  label="Засварласан төлөвлөгөө илгээх"
                  trigger={<button
                    type="button"
                    disabled={busy || operationBusy}
                    className="xstyle-d24027ffbe"
                    style={{ background: busy || operationBusy ? '#cbd5e1' : 'var(--school-teal)', cursor: busy || operationBusy ? 'not-allowed' : 'pointer' }}
                  >
                    Файл солих
                  </button>}
                >
                  {(close) => <ReplaceProgramPlanForm plan={plan} onReplace={onReplace} onClose={close} />}
                </FloatingComposer>
                <button
                  type="button"
                  disabled={busy || operationBusy}
                  onClick={async () => {
                    if (!window.confirm(`${plan.grade}-р ангийн ${plan.subject} төлөвлөгөөг устгах уу?`)) return;
                    await onDelete(plan.id);
                  }}
                  className="xstyle-d24027ffbe"
                  style={{ background: busy || operationBusy ? '#cbd5e1' : '#dc2626', cursor: busy || operationBusy ? 'not-allowed' : 'pointer' }}
                >
                  {busy || operationBusy ? 'Устгаж байна...' : 'Төлөвлөгөө устгах'}
                </button>
              </>}
            />
          ))}
        </div>}
      <FloatingComposer title="Хөтөлбөр, төлөвлөгөө оруулах" label="Хөтөлбөр, төлөвлөгөө оруулах">
        {(close) => <form onSubmit={async (event) => { await submit(event); if (documentUrl && grade && subject) close(); }} className="xstyle-3be3d706a0">
          <h3 className="xstyle-67b886d034">Хөтөлбөр илгээх</h3>
          <ClassFields
            unit={unit}
            subjects={planSubjects}
            grade={grade}
            section={section}
            subject={subject}
            onGradeChange={setGrade}
            onSectionChange={setSection}
            onSubjectChange={setSubject}
            evaluationSubjects
            hideSection
          />
          <LosslessCloudinaryUpload
            label="Хөтөлбөр, төлөвлөгөөний файл (PDF эсвэл XLSX)"
            formats={['pdf', 'xlsx']}
            required
            resetKey={uploadResetKey}
            onUploaded={(file) => { setDocumentUrl(file.url); setDocumentName(file.name); setUploadError(''); }}
            onRemoved={() => { setDocumentUrl(''); setDocumentName(''); }}
          />
          {uploadError && <small role="alert" className="xstyle-e1799de988">{uploadError}</small>}
          <textarea rows={3} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Тайлбар (заавал биш)" className="xstyle-9a23448ec5" />
          <button type="submit" disabled={busy} className="xstyle-bb7f257811" style={{ background: busy ? '#cbd5e1' : 'var(--school-teal)', cursor: busy ? 'not-allowed' : 'pointer' }}>
            {busy ? 'Илгээж байна...' : 'Хөтөлбөр илгээх'}
          </button>
        </form>}
      </FloatingComposer>
    </section>
  );
}

function ReplaceProgramPlanForm({
  plan,
  onReplace,
  onClose,
}: {
  plan: ProgramPlan;
  onReplace: Props['onReplace'];
  onClose: () => void;
}) {
  const [documentUrl, setDocumentUrl] = useState('');
  const [documentName, setDocumentName] = useState('');
  const [note, setNote] = useState(plan.note);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submitReplacement = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!documentUrl) {
      setError('Шинэ PDF эсвэл XLSX файл хавсаргана уу.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await onReplace(
        plan.id,
        documentUrl,
        documentName,
        note,
        plan.grade,
        plan.section ?? '',
        plan.subject,
      );
      onClose();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Засварласан файл илгээгдсэнгүй.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={(event) => void submitReplacement(event)} className="xstyle-3be3d706a0">
      <h3 className="xstyle-67b886d034">{plan.grade}-р анги · {plan.subject}</h3>
      <p>Шинэ файл илгээхэд одоогийн файл солигдож, менежерээр дахин хянагдана.</p>
      <LosslessCloudinaryUpload
        label="Засварласан хөтөлбөр, төлөвлөгөө (PDF эсвэл XLSX)"
        formats={['pdf', 'xlsx']}
        required
        onUploaded={(file) => { setDocumentUrl(file.url); setDocumentName(file.name); setError(''); }}
        onRemoved={() => { setDocumentUrl(''); setDocumentName(''); }}
      />
      <textarea
        rows={3}
        value={note}
        onChange={(event) => setNote(event.target.value)}
        placeholder="Тайлбар (заавал биш)"
        className="xstyle-9a23448ec5"
      />
      {error && <small role="alert" className="xstyle-e1799de988">{error}</small>}
      <button type="submit" disabled={busy} className="xstyle-bb7f257811" style={{ background: busy ? '#cbd5e1' : 'var(--school-teal)', cursor: busy ? 'not-allowed' : 'pointer' }}>
        {busy ? 'Илгээж байна...' : 'Засварласан файл илгээх'}
      </button>
    </form>
  );
}
