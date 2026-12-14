'use client';

import { FormEvent, useState } from 'react';
import LosslessCloudinaryUpload from '../../../../components/LosslessCloudinaryUpload';
import ClassFields from './ClassFields';
import FloatingComposer from './FloatingComposer';
import RecordFeedCard from './RecordFeedCard';
import {
  CurriculumType,
  getProgramPlanDocuments,
  ProgramPlanDocument,
  ProgramPlanRecordType,
} from './adminReviewTypes';

export type ProgramPlan = {
  id: string;
  documentUrl: string;
  documentName?: string;
  documents?: ProgramPlanDocument[];
  record_type?: ProgramPlanRecordType;
  curriculum_type?: CurriculumType;
  curriculum_name?: string;
  unit_plan_id?: string;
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
  onSubmit: (documents: ProgramPlanDocument[], recordType: ProgramPlanRecordType, curriculumType: CurriculumType | null, curriculumName: string, unitPlanId: string | null, note: string, grade: number, section: string, subject: string) => Promise<void>;
  onReplace: (planId: string, documents: ProgramPlanDocument[], recordType: ProgramPlanRecordType, curriculumType: CurriculumType | null, curriculumName: string, unitPlanId: string | null, note: string, grade: number, section: string, subject: string) => Promise<void>;
  onDelete: (planId: string) => Promise<void>;
}

export default function ProgramPlanPanel({
  programPlans, unit, subjects, busy: operationBusy, notificationUnread = false, onSubmit, onReplace, onDelete,
}: Props) {
  const planSubjects = subjects.filter((item) => item !== 'Бага ангийн багш');
  const [documents, setDocuments] = useState<ProgramPlanDocument[]>([]);
  const [recordType, setRecordType] = useState<ProgramPlanRecordType>('plan');
  const [curriculumType, setCurriculumType] = useState<CurriculumType>('unit');
  const [curriculumName, setCurriculumName] = useState('');
  const [unitPlanId, setUnitPlanId] = useState('new');
  const [note, setNote] = useState('');
  const [grade, setGrade] = useState(0);
  const [section, setSection] = useState('');
  const [subject, setSubject] = useState('');
  const [busy, setBusy] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [uploadResetKey, setUploadResetKey] = useState(0);
  const availableUnits = programPlans.filter((plan) =>
    plan.record_type === 'curriculum'
    && plan.curriculum_type === 'unit'
    && plan.grade === grade
    && plan.subject === subject,
  );
  const selectedUnit = availableUnits.find((plan) => plan.id === unitPlanId);

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<boolean> => {
    event.preventDefault();
    if (!documents.length) {
      setUploadError('PDF файл заавал хавсаргана.');
      return false;
    }
    if (recordType === 'curriculum' && !curriculumNameForSubmit().trim()) {
      setUploadError(curriculumType === 'unit' ? 'Нэгжийн нэр оруулна уу.' : 'Ээлжит хөтөлбөрийн нэр оруулна уу.');
      return false;
    }
    if (recordType === 'curriculum' && curriculumType === 'lesson' && !unitPlanId) {
      setUploadError('Ээлжит хөтөлбөр байрлах нэгжийг сонгоно уу.');
      return false;
    }
    setUploadError('');
    setBusy(true);
    try {
      await onSubmit(
        documents,
        recordType,
        recordType === 'curriculum' ? curriculumType : null,
        recordType === 'curriculum' ? curriculumNameForSubmit() : '',
        recordType === 'curriculum' && unitPlanId !== 'new' ? unitPlanId : null,
        note,
        grade,
        section,
        subject,
      );
      setDocuments([]);
      setNote('');
      setUploadResetKey((current) => current + 1);
      return true;
    } finally {
      setBusy(false);
    }
  };

  function curriculumNameForSubmit() {
    if (curriculumType === 'unit' && unitPlanId !== 'new') {
      return selectedUnit?.curriculum_name || getProgramPlanDocuments(selectedUnit ?? {})[0]?.documentName.replace(/\.pdf$/i, '') || '';
    }
    return curriculumName;
  }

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
              label={plan.record_type === 'curriculum'
                ? plan.curriculum_type === 'lesson' ? 'Ээлжит хөтөлбөр' : 'Нэгж хөтөлбөр'
                : 'Төлөвлөгөө'}
              title={`${plan.record_type === 'curriculum' && plan.curriculum_type === 'lesson'
                ? `${programPlans.find((unitPlan) => unitPlan.id === plan.unit_plan_id)?.curriculum_name || 'Нэгж'} / `
                : ''}${plan.curriculum_name ? `${plan.curriculum_name} · ` : ''}${plan.grade}-р анги${plan.section ? ` ${plan.section} бүлэг` : ''} · ${plan.subject}`}
              description={[
                plan.note,
                plan.returned || plan.review_status === 'returned'
                  ? `Буцаагдсан.${plan.return_reason ? ` Шалтгаан: ${plan.return_reason}` : ''} Материалаа засварлаад дахин илгээнэ үү.`
                  : '',
              ].filter(Boolean).join('\n')}
              date={plan.submittedAt}
              status={plan.approved ? 'Батлагдсан' : (plan.returned || plan.review_status === 'returned') ? 'Буцаагдсан' : 'Менежерээр хянагдаж байна'}
              attachments={getProgramPlanDocuments(plan).map((document) => ({
                name: document.documentName,
                url: document.documentUrl,
                file_type: 'document' as const,
              }))}
              unread={notificationUnread && (plan.returned || plan.review_status === 'returned')}
              action={<>
                <FloatingComposer
                  title="Материалаа солих"
                  label="Материалаа солих"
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
                    if (!window.confirm(`${plan.grade}-р ангийн ${plan.subject} материалыг устгах уу?`)) return;
                    await onDelete(plan.id);
                  }}
                  className="xstyle-d24027ffbe"
                  style={{ background: busy || operationBusy ? '#cbd5e1' : '#dc2626', cursor: busy || operationBusy ? 'not-allowed' : 'pointer' }}
                >
                  {busy || operationBusy ? 'Устгаж байна...' : 'Материал устгах'}
                </button>
              </>}
            />
          ))}
        </div>}
      <FloatingComposer title="Төлөвлөгөө, хөтөлбөр оруулах" label="Төлөвлөгөө, хөтөлбөр оруулах">
        {(close) => <form onSubmit={async (event) => { if (await submit(event)) close(); }} className="xstyle-3be3d706a0">
          <h3 className="xstyle-67b886d034">Материалын төрөл сонгоно уу</h3>
          <label className="xstyle-6a8bdeef80">
            Төрөл
            <select
              value={recordType}
              onChange={(event) => {
                setRecordType(event.target.value as ProgramPlanRecordType);
                setCurriculumName('');
                setUnitPlanId('new');
                setDocuments([]);
                setUploadError('');
                setUploadResetKey((current) => current + 1);
              }}
              className="xstyle-e69792f673"
            >
              <option value="plan">Төлөвлөгөө</option>
              <option value="curriculum">Хөтөлбөр</option>
            </select>
          </label>
          {recordType === 'curriculum' && <label className="xstyle-6a8bdeef80">
            Хөтөлбөрийн төрөл
            <select
              value={curriculumType}
              onChange={(event) => {
                setCurriculumType(event.target.value as CurriculumType);
                setCurriculumName('');
                setUnitPlanId(event.target.value === 'unit' ? 'new' : '');
                setDocuments([]);
                setUploadError('');
                setUploadResetKey((current) => current + 1);
              }}
              className="xstyle-e69792f673"
            >
              <option value="unit">Нэгж хөтөлбөр</option>
              <option value="lesson">Ээлжит хөтөлбөр</option>
            </select>
          </label>}
          <ClassFields
            unit={unit}
            subjects={planSubjects}
            grade={grade}
            section={section}
            subject={subject}
            onGradeChange={(value) => {
              setGrade(value);
              setUnitPlanId(curriculumType === 'unit' ? 'new' : '');
            }}
            onSectionChange={setSection}
            onSubjectChange={(value) => {
              setSubject(value);
              setUnitPlanId(curriculumType === 'unit' ? 'new' : '');
            }}
            evaluationSubjects
            hideSection
          />
          {recordType === 'curriculum' && curriculumType === 'unit' && <>
            <label className="xstyle-6a8bdeef80">
              Нэгж
              <select
                value={unitPlanId}
                onChange={(event) => setUnitPlanId(event.target.value)}
                className="xstyle-e69792f673"
              >
                <option value="new">Шинэ нэгж үүсгэх</option>
                {availableUnits.map((unitPlan) => (
                  <option key={unitPlan.id} value={unitPlan.id}>
                    {unitPlan.curriculum_name || getProgramPlanDocuments(unitPlan)[0]?.documentName || 'Нэргүй нэгж'}
                  </option>
                ))}
              </select>
            </label>
            {unitPlanId === 'new' && <label className="xstyle-6a8bdeef80">
              Нэгжийн нэр
              <input
                required
                value={curriculumName}
                onChange={(event) => setCurriculumName(event.target.value)}
                placeholder="Жишээ: 1-р нэгж"
                className="xstyle-e69792f673"
              />
            </label>}
          </>}
          {recordType === 'curriculum' && curriculumType === 'lesson' && <>
            <label className="xstyle-6a8bdeef80">
              Байрлах нэгж
              <select
                required
                value={unitPlanId}
                onChange={(event) => setUnitPlanId(event.target.value)}
                className="xstyle-e69792f673"
              >
                <option value="">Нэгж сонгоно уу</option>
                {availableUnits.map((unitPlan) => (
                  <option key={unitPlan.id} value={unitPlan.id}>
                    {unitPlan.curriculum_name || getProgramPlanDocuments(unitPlan)[0]?.documentName || 'Нэргүй нэгж'}
                  </option>
                ))}
              </select>
            </label>
            {!availableUnits.length && <small>Эхлээд тухайн анги, хичээлийн нэгж хөтөлбөр оруулна уу.</small>}
            <label className="xstyle-6a8bdeef80">
              Ээлжит хөтөлбөрийн нэр
              <input
                required
                value={curriculumName}
                onChange={(event) => setCurriculumName(event.target.value)}
                placeholder="Жишээ: 1-р хичээл"
                className="xstyle-e69792f673"
              />
            </label>
          </>}
          <LosslessCloudinaryUpload
            key={recordType}
            label={recordType === 'plan' ? 'Төлөвлөгөөний PDF (1 файл)' : 'Хөтөлбөрийн PDF (1–10 файл)'}
            formats={['pdf']}
            multiple={recordType === 'curriculum'}
            maxFiles={recordType === 'curriculum' ? 10 : 1}
            showUploadedFiles
            required
            resetKey={uploadResetKey}
            onUploaded={(file) => {
              setDocuments((current) => current.some((item) => item.documentUrl === file.url)
                ? current
                : [...current, { documentUrl: file.url, documentName: file.name }]);
              setUploadError('');
            }}
            onRemoved={(file) => setDocuments((current) => current.filter((item) => item.documentUrl !== file.url))}
          />
          {recordType === 'curriculum' && <small>Нэг удаад 10 хүртэл PDF нэмнэ. Дараагийн багцаар үргэлжлүүлж болно; нийт файлын тоонд хязгааргүй.</small>}
          {uploadError && <small role="alert" className="xstyle-e1799de988">{uploadError}</small>}
          <textarea rows={3} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Тайлбар (заавал биш)" className="xstyle-9a23448ec5" />
          <button type="submit" disabled={busy} className="xstyle-bb7f257811" style={{ background: busy ? '#cbd5e1' : 'var(--school-teal)', cursor: busy ? 'not-allowed' : 'pointer' }}>
            {busy ? 'Илгээж байна...' : 'Илгээх'}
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
  const [documents, setDocuments] = useState<ProgramPlanDocument[]>([]);
  const [note, setNote] = useState(plan.note);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submitReplacement = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!documents.length) {
      setError('Шинэ PDF файл хавсаргана уу.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await onReplace(
        plan.id,
        documents,
        plan.record_type ?? 'plan',
        plan.record_type === 'curriculum' ? plan.curriculum_type ?? 'unit' : null,
        plan.curriculum_name || getProgramPlanDocuments(plan)[0]?.documentName.replace(/\.pdf$/i, '') || '',
        plan.unit_plan_id ?? null,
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
      <p>{plan.record_type === 'curriculum' ? plan.curriculum_type === 'lesson' ? 'Ээлжит хөтөлбөр' : 'Нэгж хөтөлбөр' : 'Төлөвлөгөө'} · Шинэ PDF файл(ууд) илгээхэд одоогийн материал солигдоно.</p>
      <LosslessCloudinaryUpload
        label={plan.record_type === 'curriculum' ? 'Шинэ PDF файлууд (1–10)' : 'Шинэ төлөвлөгөөний PDF (1 файл)'}
        formats={['pdf']}
        multiple={plan.record_type === 'curriculum'}
        maxFiles={plan.record_type === 'curriculum' ? 10 : 1}
        showUploadedFiles
        required
        onUploaded={(file) => {
          setDocuments((current) => current.some((item) => item.documentUrl === file.url)
            ? current
            : [...current, { documentUrl: file.url, documentName: file.name }]);
          setError('');
        }}
        onRemoved={(file) => setDocuments((current) => current.filter((item) => item.documentUrl !== file.url))}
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
