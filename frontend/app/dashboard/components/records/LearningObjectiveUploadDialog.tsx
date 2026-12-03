'use client';

import { FormEvent, useState } from 'react';
import LosslessCloudinaryUpload, { type UploadedFile } from '../../../../components/LosslessCloudinaryUpload';
import { saveLearningObjective } from './learningObjectivesApi';

interface Props {
  grade: number;
  subject: string;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

export default function LearningObjectiveUploadDialog({ grade, subject, onClose, onSaved }: Props) {
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [uploadedFile, setUploadedFile] = useState<UploadedFile>();

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!uploadedFile) {
      setErrorMessage('XLSX файл хавсаргана уу.');
      return;
    }
    setBusy(true);
    setErrorMessage('');
    try {
      await saveLearningObjective(grade, subject, uploadedFile.url, uploadedFile.name);
      await onSaved();
      onClose();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Суралцахуйн зорилт хадгалагдсангүй.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
      className="xstyle-b92cf0563c"
    >
      <section role="dialog" aria-modal="true" aria-label="Суралцахуйн зорилт XLSX оруулах" className="xstyle-d7901982d1">
        <header className="xstyle-24a5c8a6d4">
          <h2 className="xstyle-41cfbc47db">{grade}-р анги · {subject}</h2>
          <button type="button" disabled={busy} onClick={onClose} className="xstyle-3dc29464eb">Хаах</button>
        </header>
        {errorMessage && <p role="alert" className="xstyle-e1799de988">{errorMessage}</p>}
        <form onSubmit={(event) => void save(event)} style={{ display: 'grid', gap: 16, padding: 18 }}>
          <LosslessCloudinaryUpload
            label="Суралцахуйн зорилтын XLSX файл"
            formats={['xlsx']}
            required
            highlightPicker
            onUploaded={setUploadedFile}
            onRemoved={() => setUploadedFile(undefined)}
          />
          <button
            type="submit"
            disabled={busy || !uploadedFile}
            className="xstyle-bb7f257811"
            style={{
              background: busy || !uploadedFile ? '#94a3b8' : '#0f766e',
              color: '#fff',
              border: 0,
              fontWeight: 700,
              boxShadow: busy || !uploadedFile ? 'none' : '0 3px 8px rgba(15, 118, 110, 0.24)',
              cursor: busy || !uploadedFile ? 'not-allowed' : 'pointer',
            }}
          >
            {busy ? 'Хадгалж байна...' : 'Хадгалах'}
          </button>
        </form>
      </section>
    </div>
  );
}
