'use client';

import { useState } from 'react';
import CertificateUpload from '../../../../components/CertificateUpload';
import FloatingComposer from '../records/FloatingComposer';
import AnnouncementAttachments from '../records/AnnouncementAttachments';
import type { AnnouncementAttachment } from '../records/attachmentTypes';

interface Props {
  onAddTraining: (training: {
    name: string;
    startDate: string;
    endDate: string;
    trainingType: 'Үндсэн' | 'Төрөлжсөн' | 'Сонголтот' | 'Ажлын байран дээрх сургалт' | 'Бусад';
    certificateUrl: string;
    imageUrl?: string;
    attachments: AnnouncementAttachment[];
  }) => void;
}

export default function TrainingForm({ onAddTraining }: Props) {
  const [name, setName] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [trainingType, setTrainingType] = useState<'' | 'Үндсэн' | 'Төрөлжсөн' | 'Сонголтот' | 'Ажлын байран дээрх сургалт' | 'Бусад'>('');
  const [certificateUrl, setCertificateUrl] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [attachments, setAttachments] = useState<AnnouncementAttachment[]>([]);
  const [errorMessage, setErrorMessage] = useState('');
  const [uploadResetKey, setUploadResetKey] = useState(0);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !trainingType || !startDate || !endDate || !certificateUrl) {
      setErrorMessage('Сургалтын нэр, төрөл, огноо болон сертификатын файлыг заавал оруулна уу.');
      return;
    }
    setErrorMessage('');

    onAddTraining({
      name,
      startDate,
      endDate,
      trainingType,
      certificateUrl,
      imageUrl: imageUrl || undefined,
      attachments,
    });

    setName('');
    setStartDate('');
    setEndDate('');
    setTrainingType('');
    setCertificateUrl('');
    setImageUrl('');
    setAttachments([]);
    setUploadResetKey((current) => current + 1);
  };

  return (
    <FloatingComposer title="Шинэ сургалт бүртгэх" label="Шинэ сургалт бүртгэх">
    {(close) => <form onSubmit={(event) => { handleSubmit(event); if (name && trainingType && startDate && endDate && certificateUrl) close(); }} className="xstyle-ff940922e2">
      <h4 className="xstyle-d011b40fe7">➕ Шинэ сургалт бүртгэх</h4>
      
      <div className="xstyle-6360c89539">
        <label className={["required-field-label", "xstyle-02c9e5b7d6"].filter(Boolean).join(' ')} >Сургалтын нэр
          <input 
            type="text" 
            placeholder="Сургалтын нэр оруулах..."
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            className="xstyle-918c27c9b1"
          />
        </label>
        <label className="xstyle-2d1324b18e">
          Сургалтын төрөл
          <select required value={trainingType} onChange={(event) => setTrainingType(event.target.value as typeof trainingType)} className="xstyle-918c27c9b1">
            <option value="" disabled>Сургалтын төрөл сонгох</option>
            {['Үндсэн', 'Төрөлжсөн', 'Сонголтот', 'Ажлын байран дээрх сургалт', 'Бусад'].map((item) => <option key={item}>{item}</option>)}
          </select>
        </label>

        <div className="xstyle-65b28caa76">
          <label className={["required-field-label", "xstyle-4e087f90d0"].filter(Boolean).join(' ')} >Эхэлсэн огноо
            <input 
              type="date" 
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              required
              className="xstyle-ffca6633ae"
            />
          </label>
          <label className={["required-field-label", "xstyle-4e087f90d0"].filter(Boolean).join(' ')} >Дууссан огноо
            <input 
              type="date" 
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              required
              className="xstyle-ffca6633ae"
            />
          </label>
        </div>
      </div>

      <div className="xstyle-8e23c96bab">
        <CertificateUpload required resetKey={uploadResetKey} onUploadSuccess={(url) => setCertificateUrl(url)} onRemove={() => setCertificateUrl('')} />
        <CertificateUpload label="Зургийн файл" onUploadSuccess={(url) => setImageUrl(url)} onRemove={() => setImageUrl('')} />
      </div>
      <AnnouncementAttachments attachments={attachments} onChange={setAttachments} resetKey={uploadResetKey} />

      {errorMessage && <p role="alert" className="xstyle-c38bf8b3de">{errorMessage}</p>}
      <button 
        type="submit"
        className="xstyle-6f532409d1"
      >
        Нэмэх & Хадгалах
      </button>
    </form>}
    </FloatingComposer>
  );
}