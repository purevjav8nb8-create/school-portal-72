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
  showUploadedFiles?: boolean;
  required?: boolean;
  highlightPicker?: boolean;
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
  showUploadedFiles = false,
  required = false,
  highlightPicker = false,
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
    const selectedFiles = Array.from(event.target.files ?? []);
    const remaining = multiple ? Math.max(0, maxFiles - uploadedFiles.length) : maxFiles;
    const files = selectedFiles.slice(0, remaining);
    if (!files.length) {
      if (selectedFiles.length) setMessage(`Нэг удаад хамгийн ихдээ ${maxFiles} файл хавсаргана.`);
      event.target.value = '';
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      const concurrency = Math.min(3, files.length);
      let nextIndex = 0;
      await Promise.all(Array.from({ length: concurrency }, async () => {
        while (nextIndex < files.length) {
          const file = files[nextIndex];
          nextIndex += 1;
          await uploadFile(file);
        }
      }));
      if (selectedFiles.length > files.length) setMessage(`Нэг удаад хамгийн ихдээ ${maxFiles} файл хавсаргана.`);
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
    <div className="xstyle-1eb24596cd">
      <div className="xstyle-6a8bdeef80">
        {label}{required && <span aria-hidden="true" className="xstyle-865b46a497">*</span>}
      </div>
      {(multiple || uploadedFiles.length === 0) && (
        <label
          htmlFor={inputId}
          className="xstyle-26030f7449"
          style={{
            background: busy ? '#e2e8f0' : highlightPicker ? '#0f766e' : '#fff',
            color: busy ? '#475569' : highlightPicker ? '#fff' : undefined,
            border: highlightPicker ? '2px solid #0f766e' : undefined,
            borderRadius: highlightPicker ? 10 : undefined,
            boxShadow: highlightPicker ? '0 4px 12px rgba(15, 118, 110, 0.24)' : undefined,
            fontWeight: highlightPicker ? 700 : undefined,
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
            className="xstyle-22dff83b7a"
          />
        </label>
      )}
      {(!multiple || showUploadedFiles) && uploadedFiles.map((file) => (
        <CloudinaryUploadedFile key={file.url} file={file} onRemove={removeFile} />
      ))}
      {message && <small role="alert" className="xstyle-e1799de988">{message}</small>}
    </div>
  );
}
