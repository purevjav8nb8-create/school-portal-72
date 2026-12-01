'use client';

import { FormEvent, useState } from 'react';
import LosslessCloudinaryUpload from '../../../../components/LosslessCloudinaryUpload';
import ClassFields from './ClassFields';
import FloatingComposer from './FloatingComposer';
import RecordFeedCard from './RecordFeedCard';

export type ProgramPlan = {
  documentUrl: string;
  documentName?: string;
  note: string;
  grade: number;
  section?: string;
  subject: string;
  approved: boolean;
  returned?: boolean;
  review_status?: 'pending' | 'returned' | 'approved';
  submittedAt: string;
  reviewedAt?: string;
};

interface Props {
  programPlan?: ProgramPlan;
  unit: string;
  subjects: string[];
  busy: boolean;
  notificationUnread?: boolean;
  onSubmit: (documentUrl: string, documentName: string, note: string, grade: number, section: string, subject: string) => Promise<void>;
  onDelete: () => Promise<void>;
}

export default function ProgramPlanPanel({ programPlan, unit, subjects, busy: operationBusy, notificationUnread = false, onSubmit, onDelete }: Props) {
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
      setUploadError('PDF файл заавал хавсаргана.');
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
        <p className="xstyle-6498331997">Материалаа илгээгээд баталгаажуулалтын төлөвөө эндээс харна.</p>
      </header>
      <RecordFeedCard
        label="Хөтөлбөр, төлөвлөгөө"
        title={programPlan ? `${programPlan.grade}-р анги${programPlan.section ? ` ${programPlan.section} бүлэг` : ''} · ${programPlan.subject}` : 'Материал илгээгээгүй'}
        description={[programPlan?.note, programPlan?.returned || programPlan?.review_status === 'returned' ? 'Материалаа засварлаад дахин илгээнэ үү.' : ''].filter(Boolean).join('\n')}
        date={programPlan?.submittedAt}
        status={programPlan?.approved ? 'Батлагдсан' : (programPlan?.returned || programPlan?.review_status === 'returned') ? 'Засуулахаар буцаасан' : programPlan ? 'Менежерээр хянагдаж байна' : 'Илгээгээгүй'}
        attachments={programPlan?.documentUrl ? [{ name: programPlan.documentName || 'Хөтөлбөр, төлөвлөгөө.pdf', url: programPlan.documentUrl, file_type: 'document' }] : []}
        unread={notificationUnread}
        action={programPlan && <button
          type="button"
          disabled={busy || operationBusy}
          onClick={async () => {
            if (!window.confirm('Хөтөлбөр, төлөвлөгөөг устгах уу? Устгасны дараа дахин илгээж болно.')) return;
            await onDelete();
          }}
          className="xstyle-d24027ffbe" style={{ "background": (busy || operationBusy ? '#cbd5e1' : '#dc2626'), "cursor": (busy || operationBusy ? 'not-allowed' : 'pointer') }}
        >
          {busy || operationBusy ? 'Устгаж байна...' : 'Төлөвлөгөө устгах'}
        </button>}
      />
      <FloatingComposer title="Хөтөлбөр, төлөвлөгөө оруулах" label="Хөтөлбөр, төлөвлөгөө оруулах">
      {(close) => <form onSubmit={async (event) => { await submit(event); if (documentUrl && grade && subject) close(); }} className="xstyle-3be3d706a0">
        <h3 className="xstyle-67b886d034">Хөтөлбөр илгээх</h3>
        <ClassFields
          unit={unit}
          subjects={subjects}
          grade={grade}
          section={section}
          subject={subject}
          onGradeChange={setGrade}
          onSectionChange={setSection}
          onSubjectChange={setSubject}
          hideSection
        />
          <LosslessCloudinaryUpload
            label="Хөтөлбөр, төлөвлөгөөний файл (зөвхөн PDF)"
            formats={['pdf']}
            required
            resetKey={uploadResetKey}
            onUploaded={(file) => { setDocumentUrl(file.url); setDocumentName(file.name); setUploadError(''); }}
            onRemoved={() => { setDocumentUrl(''); setDocumentName(''); }}
          />
          {uploadError && <small role="alert" className="xstyle-e1799de988">{uploadError}</small>}
        <textarea rows={3} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Тайлбар (заавал биш)" className="xstyle-9a23448ec5" />
        <button type="submit" disabled={busy} className="xstyle-bb7f257811" style={{ "background": (busy ? '#cbd5e1' : 'var(--school-teal)'), "cursor": (busy ? 'not-allowed' : 'pointer') }}>
          {busy ? 'Илгээж байна...' : 'Хөтөлбөр илгээх'}
        </button>
      </form>}
      </FloatingComposer>
    </section>
  );
}
