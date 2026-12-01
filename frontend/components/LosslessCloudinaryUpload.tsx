'use client';

import { useEffect, useId, useState } from 'react';
import type { ChangeEvent } from 'react';
import { Paperclip } from 'lucide-react';
import { uploadCloudinaryFile, type UploadedFile } from './cloudinaryUpload';
import CloudinaryUploadedFile from './CloudinaryUploadedFile';

export { uploadCloudinaryFile } from './cloudinaryUpload';
export type { UploadedFile } from './cloudinaryUpload';

interface Props {
  label: string;
  formats: string[];
  preserveQuality?: boolean;
  multiple?: boolean;
  maxFiles?: number;
  required?: boolean;
  resetKey?: string | number;
  onUploaded: (file: UploadedFile) => void;
  onRemoved?: (file: UploadedFile) => void;
}

export default function LosslessCloudinaryUpload({
  label,
  formats,
  preserveQuality = false,
  multiple = false,
  maxFiles = 1,
  required = false,
  resetKey,
  onUploaded,
  onRemoved,
}: Props) {
  const inputId = useId();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [uploadedFiles, setUploadedFiles] = useState<UploadedFile[]>([]);
  const accept = formats.map((format) => `.${format}`).join(',');

  useEffect(() => {
    setUploadedFiles([]);
  }, [resetKey]);

  const uploadFile = async (file: File) => {
    const uploadedFile = await uploadCloudinaryFile(file, formats, { preserveQuality });
    setUploadedFiles((current) => multiple ? [...current, uploadedFile].slice(-maxFiles) : [uploadedFile]);
    onUploaded(uploadedFile);
    setMessage('');
  };

  const handleFiles = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []).slice(0, maxFiles);
    if (!files.length) return;
    setBusy(true);
    setMessage('');
    try {
      for (const file of files) await uploadFile(file);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Файл upload хийгдсэнгүй.');
    } finally {
      setBusy(false);
      event.target.value = '';
    }
  };

  const removeFile = (file: UploadedFile) => {
    setUploadedFiles((current) => current.filter((item) => item.url !== file.url));
    onRemoved?.(file);
  };

  return (
    <div style={{ display: 'grid', gap: 4, minWidth: 0 }}>
      <div style={{ color: '#334155', fontSize: 12, fontWeight: 600 }}>
        {label}{required && <span aria-hidden="true" style={{ color: '#dc2626', marginLeft: 3 }}>*</span>}
      </div>
      {(multiple || uploadedFiles.length === 0) && (
        <label
          htmlFor={inputId}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            minHeight: 28,
            padding: '4px 8px',
            border: '1px solid #cbd5e1',
            borderRadius: 4,
            background: busy ? '#f1f5f9' : '#fff',
            color: '#94a3b8',
            fontSize: 11,
            cursor: busy ? 'wait' : 'pointer',
          }}
        >
          <Paperclip size={13} />
          <span>{busy ? 'Файл байршуулж байна...' : 'Энд дарж файл хавсаргана уу.'}</span>
          <input
            id={inputId}
            type="file"
            accept={accept}
            multiple={multiple}
            disabled={busy}
            onChange={(event) => void handleFiles(event)}
            style={{ display: 'none' }}
          />
        </label>
      )}
      {!multiple && uploadedFiles.map((file) => (
        <CloudinaryUploadedFile key={file.url} file={file} onRemove={removeFile} />
      ))}
      {message && <small role="alert" style={{ color: '#b91c1c' }}>{message}</small>}
    </div>
  );
}
