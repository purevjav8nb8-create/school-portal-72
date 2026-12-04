'use client';

import { useEffect, useRef, useState } from 'react';
import { FileSpreadsheet } from 'lucide-react';
import { getWorkbookPreview, type WorkbookPreview } from './learningObjectivesApi';

interface Props {
  objectiveId: string;
  documentName: string;
}

export default function LearningObjectiveWorkbookThumbnail({ objectiveId, documentName }: Props) {
  const previewRef = useRef<HTMLDivElement>(null);
  const [preview, setPreview] = useState<WorkbookPreview>();
  const [previewError, setPreviewError] = useState('');

  useEffect(() => {
    let active = true;
    let requested = false;
    let observer: IntersectionObserver | undefined;

    const loadPreview = () => {
      if (requested) return;
      requested = true;
      void getWorkbookPreview(objectiveId, 0, 0, 5)
        .then((result) => {
          if (active) setPreview(result);
        })
        .catch((error: unknown) => {
          if (active) {
            setPreviewError(error instanceof Error ? error.message : 'XLSX preview ачаалж чадсангүй.');
          }
        });
    };

    if (previewRef.current && 'IntersectionObserver' in window) {
      observer = new IntersectionObserver((entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          observer?.disconnect();
          loadPreview();
        }
      }, { rootMargin: '120px' });
      observer.observe(previewRef.current);
    } else {
      loadPreview();
    }

    return () => {
      active = false;
      observer?.disconnect();
    };
  }, [objectiveId]);

  return (
    <div
      ref={previewRef}
      aria-label={`${documentName} XLSX preview`}
      title={previewError || undefined}
      style={{
        position: 'absolute',
        inset: 0,
        overflow: 'hidden',
        background: '#fff',
        display: 'grid',
        placeItems: 'center',
      }}
    >
      {preview?.rows.length ? (
        <div style={{ width: '100%', height: '100%', padding: 6, overflow: 'hidden' }}>
          <small style={{ display: 'block', height: 15, overflow: 'hidden', fontSize: 9, fontWeight: 700, color: '#15803d', whiteSpace: 'nowrap' }}>
            {preview.sheets[0]?.name}
          </small>
          <table style={{ width: '100%', height: 'calc(100% - 15px)', tableLayout: 'fixed', borderCollapse: 'collapse', fontSize: 8, lineHeight: 1.2 }}>
            <tbody>
              {Array.from({ length: 5 }, (_, rowIndex) => {
                const row = preview.rows[rowIndex] ?? [];
                return (
                  <tr key={rowIndex}>
                    {Array.from({ length: 5 }, (_, cellIndex) => (
                      <td
                        key={cellIndex}
                        title={row[cellIndex] ?? ''}
                        style={{
                          width: '20%',
                          height: '20%',
                          overflow: 'hidden',
                          border: '1px solid #dbe3ec',
                          background: rowIndex === 0 ? '#ecfdf5' : '#fff',
                          color: '#334155',
                          whiteSpace: 'nowrap',
                          textOverflow: 'clip',
                        }}
                      >
                        {row[cellIndex] ?? ''}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div style={{ display: 'grid', justifyItems: 'center', gap: 4, color: previewError ? '#b91c1c' : '#15803d' }}>
          <FileSpreadsheet size={42} aria-hidden="true" />
          {previewError && <small role="alert">Preview ачаалсангүй</small>}
        </div>
      )}
    </div>
  );
}
