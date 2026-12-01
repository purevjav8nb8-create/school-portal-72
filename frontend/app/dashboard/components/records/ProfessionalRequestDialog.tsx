'use client';

import { FormEventHandler } from 'react';
import LosslessCloudinaryUpload from '../../../../components/LosslessCloudinaryUpload';

interface Props {
  requestOpen: 'award' | 'degree' | null;
  requestedAward: string;
  onRequestedAwardChange: (value: string) => void;
  customRequestedAward: string;
  onCustomRequestedAwardChange: (value: string) => void;
  awardJustification: string;
  onAwardJustificationChange: (value: string) => void;
  requestedDegree: string;
  onRequestedDegreeChange: (value: string) => void;
  onRequestClose: () => void;
  onAwardRequestSubmit: FormEventHandler<HTMLFormElement>;
  onDegreeRequestSubmit: FormEventHandler<HTMLFormElement>;
  onAwardFileChange: (field: 'application_url' | 'meeting_minutes_url' | 'reference_url', url: string) => void;
}

const field = { padding: 8, border: '1px solid #cbd5e1', borderRadius: 6, background: '#fff' };
const overlay = { position: 'fixed' as const, inset: 0, zIndex: 60, display: 'grid', placeItems: 'center', padding: 16, background: 'rgba(15, 23, 42, 0.55)' };
const actions = { display: 'flex', justifyContent: 'flex-end', gap: 8 };

export default function ProfessionalRequestDialog({
  requestOpen, requestedAward, onRequestedAwardChange, customRequestedAward,
  onCustomRequestedAwardChange, awardJustification, onAwardJustificationChange,
  requestedDegree, onRequestedDegreeChange, onRequestClose, onAwardRequestSubmit,
  onDegreeRequestSubmit, onAwardFileChange,
}: Props) {
  if (!requestOpen) return null;

  return (
    <div role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onRequestClose(); }} style={overlay}>
      <section
        role="dialog"
        aria-modal="true"
        aria-label={requestOpen === 'award' ? 'Шагналын хүсэлт' : 'Мэргэжлийн зэргийн хүсэлт'}
        style={requestOpen === 'award'
          ? { width: 'min(560px, 100%)', maxHeight: '85vh', overflowY: 'auto', padding: 20, background: '#fff', borderRadius: 12, boxShadow: '0 20px 60px rgba(15, 23, 42, 0.3)' }
          : { width: 'min(460px, 100%)', padding: 20, background: '#fff', borderRadius: 12, boxShadow: '0 20px 60px rgba(15, 23, 42, 0.3)' }}
      >
        {requestOpen === 'award' ? (
          <>
            <h3 style={{ margin: '0 0 14px' }}>Шагналд хүсэлт гаргах</h3>
            <form onSubmit={onAwardRequestSubmit} style={{ display: 'grid', gap: 12 }}>
              <label style={{ display: 'grid', gap: 6, fontWeight: 700 }}>Хүсэлт гаргах шагнал
                <select required value={requestedAward} onChange={(event) => onRequestedAwardChange(event.target.value)} style={field}>
                  <option value="">Шагнал сонгох</option>{['Арга зүйч багш', 'Ахлах багш', 'Багшийн алдар', 'Жуух бичиг', 'Боловсролын тэргүүний ажилтан', 'Хөдөлмөрийн хүндэт медаль', 'Алтан гадас', 'Хөдөлмөрийн гавьяаны Улаан тугийн одон', 'Бусад'].map((name) => <option key={name} value={name}>{name}</option>)}
                </select>
              </label>
              {requestedAward === 'Бусад' && <input required placeholder="Хүсэлт гаргах шагналын нэр" value={customRequestedAward} onChange={(event) => onCustomRequestedAwardChange(event.target.value)} style={field} />}
              <LosslessCloudinaryUpload label="Анкет (зөвхөн PDF)" formats={['pdf']} required onUploaded={(file) => onAwardFileChange('application_url', file.url)} onRemoved={() => onAwardFileChange('application_url', '')} />
              <LosslessCloudinaryUpload label="Хамт олны хурлын протокол (зөвхөн PDF)" formats={['pdf']} required onUploaded={(file) => onAwardFileChange('meeting_minutes_url', file.url)} onRemoved={() => onAwardFileChange('meeting_minutes_url', '')} />
              <LosslessCloudinaryUpload label="Тодорхойлолт (зөвхөн PDF)" formats={['pdf']} required onUploaded={(file) => onAwardFileChange('reference_url', file.url)} onRemoved={() => onAwardFileChange('reference_url', '')} />
              <label style={{ display: 'grid', gap: 6, fontWeight: 700 }}>Шагнуулах үндэслэл
                <textarea required value={awardJustification} onChange={(event) => onAwardJustificationChange(event.target.value)} rows={4} style={{ ...field, resize: 'vertical' }} placeholder="Шагналд тодорхойлох үндэслэлээ бичнэ үү" />
              </label>
              <div style={actions}>
                <button type="button" onClick={onRequestClose}>Буцах</button>
                <button type="submit">Хүсэлт илгээх</button>
              </div>
            </form>
          </>
        ) : (
          <>
            <h3 style={{ margin: '0 0 14px' }}>Зэрэг хүсэх</h3>
            <form onSubmit={onDegreeRequestSubmit} style={{ display: 'grid', gap: 12 }}>
              <label style={{ display: 'grid', gap: 6, fontWeight: 700 }}>Хүсэлт гаргах зэрэг
                <select required value={requestedDegree} onChange={(event) => onRequestedDegreeChange(event.target.value)} style={field}>
                  <option value="">Зэрэг сонгох</option>{['Заах аргач', 'Тэргүүлэх', 'Зөвлөх'].map((name) => <option key={name} value={name}>{name}</option>)}
                </select>
              </label>
              <div style={actions}>
                <button type="button" onClick={onRequestClose}>Буцах</button>
                <button type="submit">Хүсэлт илгээх</button>
              </div>
            </form>
          </>
        )}
      </section>
    </div>
  );
}
