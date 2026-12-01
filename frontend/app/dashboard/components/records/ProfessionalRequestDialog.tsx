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

export default function ProfessionalRequestDialog({
  requestOpen, requestedAward, onRequestedAwardChange, customRequestedAward,
  onCustomRequestedAwardChange, awardJustification, onAwardJustificationChange,
  requestedDegree, onRequestedDegreeChange, onRequestClose, onAwardRequestSubmit,
  onDegreeRequestSubmit, onAwardFileChange,
}: Props) {
  if (!requestOpen) return null;

  return (
    <div role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onRequestClose(); }} className="xstyle-06786caad3">
      <section
        role="dialog"
        aria-modal="true"
        aria-label={requestOpen === 'award' ? 'Шагналын хүсэлт' : 'Мэргэжлийн зэргийн хүсэлт'}
        className={requestOpen === 'award' ? "xstyle-c57751dd40" : "xstyle-554e653ea0"}
      >
        {requestOpen === 'award' ? (
          <>
            <h3 className="xstyle-11188986f9">Шагналд хүсэлт гаргах</h3>
            <form onSubmit={onAwardRequestSubmit} className="xstyle-564c62e75b">
              <label className="xstyle-8fe5049ebc">Хүсэлт гаргах шагнал
                <select required value={requestedAward} onChange={(event) => onRequestedAwardChange(event.target.value)} className="xstyle-e69792f673">
                  <option value="">Шагнал сонгох</option>{['Арга зүйч багш', 'Ахлах багш', 'Багшийн алдар', 'Жуух бичиг', 'Боловсролын тэргүүний ажилтан', 'Хөдөлмөрийн хүндэт медаль', 'Алтан гадас', 'Хөдөлмөрийн гавьяаны Улаан тугийн одон', 'Бусад'].map((name) => <option key={name} value={name}>{name}</option>)}
                </select>
              </label>
              {requestedAward === 'Бусад' && <input required placeholder="Хүсэлт гаргах шагналын нэр" value={customRequestedAward} onChange={(event) => onCustomRequestedAwardChange(event.target.value)} className="xstyle-e69792f673" />}
              <LosslessCloudinaryUpload label="Анкет (зөвхөн PDF)" formats={['pdf']} required onUploaded={(file) => onAwardFileChange('application_url', file.url)} onRemoved={() => onAwardFileChange('application_url', '')} />
              <LosslessCloudinaryUpload label="Хамт олны хурлын протокол (зөвхөн PDF)" formats={['pdf']} required onUploaded={(file) => onAwardFileChange('meeting_minutes_url', file.url)} onRemoved={() => onAwardFileChange('meeting_minutes_url', '')} />
              <LosslessCloudinaryUpload label="Тодорхойлолт (зөвхөн PDF)" formats={['pdf']} required onUploaded={(file) => onAwardFileChange('reference_url', file.url)} onRemoved={() => onAwardFileChange('reference_url', '')} />
              <label className="xstyle-8fe5049ebc">Шагнуулах үндэслэл
                <textarea required value={awardJustification} onChange={(event) => onAwardJustificationChange(event.target.value)} rows={4} className="xstyle-1230646165" placeholder="Шагналд тодорхойлох үндэслэлээ бичнэ үү" />
              </label>
              <div className="xstyle-84025fa29e">
                <button type="button" onClick={onRequestClose}>Буцах</button>
                <button type="submit">Хүсэлт илгээх</button>
              </div>
            </form>
          </>
        ) : (
          <>
            <h3 className="xstyle-11188986f9">Зэрэг хүсэх</h3>
            <form onSubmit={onDegreeRequestSubmit} className="xstyle-564c62e75b">
              <label className="xstyle-8fe5049ebc">Хүсэлт гаргах зэрэг
                <select required value={requestedDegree} onChange={(event) => onRequestedDegreeChange(event.target.value)} className="xstyle-e69792f673">
                  <option value="">Зэрэг сонгох</option>{['Заах аргач', 'Тэргүүлэх', 'Зөвлөх'].map((name) => <option key={name} value={name}>{name}</option>)}
                </select>
              </label>
              <div className="xstyle-84025fa29e">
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
