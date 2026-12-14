'use client';

import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { getAttachmentDocxPreview } from './adminReviewApi';

export default function DocxPreviewDialog({
  name,
  url,
  onClose,
}: {
  name: string;
  url: string;
  onClose: () => void;
}) {
  const contentRef = useRef<HTMLDivElement>(null);
  const styleRef = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const content = contentRef.current;
    if (!content) return;
    let active = true;
    if (!name.toLowerCase().endsWith('.docx')) {
      setBusy(false);
      setError('Хуучин DOC файлыг урьдчилан харахын тулд DOCX эсвэл PDF болгон хувиргана уу.');
      return () => { active = false; };
    }

    const load = async () => {
      setBusy(true);
      setError('');
      try {
        const file = await getAttachmentDocxPreview(url);
        const { renderAsync } = await import('docx-preview');
        if (!active) return;
        await renderAsync(file, content, styleRef.current ?? undefined, {
          className: 'docx-preview',
          inWrapper: true,
        });
      } catch (previewError) {
        if (active) setError(previewError instanceof Error ? previewError.message : 'DOCX файлыг нээж чадсангүй.');
      } finally {
        if (active) setBusy(false);
      }
    };

    void load();
    return () => {
      active = false;
      content.replaceChildren();
      styleRef.current?.replaceChildren();
    };
  }, [name, url]);

  return (
    <div role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }} className="xstyle-06786caad3">
      <section
        role="dialog"
        aria-modal="true"
        aria-label={name}
        style={{ width: 'min(96vw, 1100px)', height: '90vh', background: '#fff', borderRadius: 12, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
      >
        <header className="xstyle-e856cfb859">
          <strong>{name}</strong>
          <button type="button" onClick={onClose} aria-label="Хаах" className="xstyle-63682c6212"><X size={18} /></button>
        </header>
        <div ref={styleRef} aria-hidden="true" />
        {error && <p role="alert" className="xstyle-e1799de988">{error}</p>}
        {busy && <p style={{ padding: 16 }}>DOCX уншиж байна...</p>}
        <div ref={contentRef} style={{ overflow: 'auto', flex: 1, background: '#e2e8f0', padding: 16 }} />
      </section>
    </div>
  );
}
