'use client';

import { useEffect, useRef, useState } from 'react';
import { Download, Eye, FileSpreadsheet, Trash2 } from 'lucide-react';
import { getWorkbookPreview, type LearningObjective, type WorkbookPreview } from './learningObjectivesApi';
import { cloudinaryDownloadUrl } from './cloudinaryUrls';

interface Props {
  record: LearningObjective;
  busy: boolean;
  onView: () => void;
  onDelete: () => void;
}

export default function LearningObjectiveFileCard({ record, busy, onView, onDelete }: Props) {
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
      void getWorkbookPreview(record.id, 0, 0, 5)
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
  }, [record.id]);

  return (
    <div style={{ display: 'grid', gap: 8 }}>
      <div style={{
        position: 'relative',
        minHeight: 98,
        padding: 10,
        border: '1px solid #dbe3ec',
        borderRadius: 9,
        background: 'linear-gradient(135deg, #ffffff, #f1f5f9)',
        boxShadow: '0 2px 6px rgba(15, 23, 42, 0.06)',
        display: 'grid',
        gridTemplateColumns: '96px minmax(0, 1fr)',
        gap: 10,
        alignItems: 'center',
      }}>
        <div
          ref={previewRef}
          aria-label={`${record.document_name} XLSX preview`}
          title={previewError || undefined}
          style={{
            position: 'relative',
            width: 96,
            height: 68,
            overflow: 'hidden',
            border: '1px solid #cbd5e1',
            borderRadius: 7,
            background: '#fff',
            display: 'grid',
            placeItems: 'center',
          }}
        >
          {preview?.rows.length ? (
            <div style={{ width: '100%', height: '100%', padding: 3, overflow: 'hidden' }}>
              <small style={{ display: 'block', height: 10, overflow: 'hidden', fontSize: 6, fontWeight: 700, color: '#15803d', whiteSpace: 'nowrap' }}>
                {preview.sheets[0]?.name}
              </small>
              <table style={{ width: '100%', tableLayout: 'fixed', borderCollapse: 'collapse', fontSize: 5, lineHeight: 1.2 }}>
                <tbody>
                  {preview.rows.slice(0, 4).map((row, rowIndex) => (
                    <tr key={rowIndex}>
                      {row.slice(0, 4).map((cell, cellIndex) => (
                        <td
                          key={cellIndex}
                          title={cell}
                          style={{
                            width: '25%',
                            maxWidth: 22,
                            height: 10,
                            overflow: 'hidden',
                            border: '1px solid #dbe3ec',
                            background: rowIndex === 0 ? '#ecfdf5' : '#fff',
                            color: '#334155',
                            whiteSpace: 'nowrap',
                            textOverflow: 'clip',
                          }}
                        >
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div style={{ display: 'grid', justifyItems: 'center', gap: 2, color: previewError ? '#b91c1c' : '#15803d' }}>
              <FileSpreadsheet size={30} aria-hidden="true" />
              {previewError && <small role="alert" style={{ fontSize: 6 }}>Preview алдаа</small>}
            </div>
          )}
          <div style={{
            position: 'absolute',
            right: 3,
            bottom: 3,
            display: 'flex',
            gap: 3,
            padding: 3,
            borderRadius: 6,
            background: 'rgba(255, 255, 255, 0.9)',
            boxShadow: '0 1px 4px rgba(15, 23, 42, 0.14)',
          }}>
            <button
              type="button"
              disabled={busy}
              onClick={onView}
              aria-label={`${record.document_name} харах`}
              title="Файлыг харах"
              style={{ display: 'grid', placeItems: 'center', border: 0, borderRadius: 4, padding: 4, background: '#e2e8f0', color: '#0f172a', cursor: busy ? 'not-allowed' : 'pointer' }}
            >
              <Eye size={13} aria-hidden="true" />
            </button>
            {record.document_url && (
              <a
                href={cloudinaryDownloadUrl(record.document_url, record.document_name)}
                aria-label={`${record.document_name} татах`}
                title="Файл татах"
                style={{ display: 'grid', placeItems: 'center', borderRadius: 4, padding: 4, background: '#e2e8f0', color: '#0f172a' }}
              >
                <Download size={13} aria-hidden="true" />
              </a>
            )}
          </div>
        </div>
        <div style={{ minWidth: 0, paddingRight: 2 }}>
          <small style={{ display: 'block', marginBottom: 5, color: '#475569', fontWeight: 700 }}>XLSX ФАЙЛ</small>
          <span title={record.document_name} style={{ display: 'block', overflowWrap: 'anywhere', fontWeight: 600, fontSize: 13 }}>{record.document_name}</span>
        </div>
      </div>
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button type="button" disabled={busy} onClick={onDelete} className="xstyle-d1803029a8">
          <Trash2 size={14} aria-hidden="true" /> Устгах
        </button>
      </div>
    </div>
  );
}
