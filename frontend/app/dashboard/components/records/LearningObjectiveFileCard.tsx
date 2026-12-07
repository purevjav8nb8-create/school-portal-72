'use client';

import { Download, Eye, Trash2, Upload } from 'lucide-react';
import type { LearningObjective } from './learningObjectivesApi';
import { cloudinaryDownloadUrl } from './cloudinaryUrls';
import LearningObjectiveWorkbookThumbnail from './LearningObjectiveWorkbookThumbnail';

interface Props {
  record: LearningObjective;
  busy: boolean;
  allowUpload?: boolean;
  onView: () => void;
  onUpload: () => void;
  onDelete: () => void;
}

export default function LearningObjectiveFileCard({ record, busy, allowUpload = true, onView, onUpload, onDelete }: Props) {
  return (
    <div style={{ display: 'grid', height: '100%' }}>
      <div style={{
        position: 'relative',
        minHeight: 150,
        height: '100%',
        border: '1px solid #dbe3ec',
        borderRadius: 9,
        background: 'linear-gradient(135deg, #ffffff, #f1f5f9)',
        boxShadow: '0 2px 6px rgba(15, 23, 42, 0.06)',
        overflow: 'hidden',
      }}>
        <LearningObjectiveWorkbookThumbnail objectiveId={record.id} documentName={record.document_name} />
        <div style={{
          position: 'absolute',
          inset: 'auto 0 0',
          display: 'flex',
          alignItems: 'flex-end',
          justifyContent: 'space-between',
          gap: 8,
          padding: '28px 8px 8px',
          background: 'linear-gradient(transparent, rgba(15, 23, 42, 0.84))',
          color: '#fff',
        }}>
          <div style={{ minWidth: 0 }}>
            <small style={{ display: 'block', marginBottom: 3, fontWeight: 700, fontSize: 10 }}>XLSX ФАЙЛ</small>
            <span title={record.document_name} style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 700, fontSize: 13 }}>
              {record.document_name}
            </span>
          </div>
          <div style={{ display: 'flex', flexShrink: 0, gap: 4 }}>
            <button
              type="button"
              disabled={busy}
              onClick={onView}
              aria-label={`${record.document_name} харах`}
              title="Файлыг харах"
              style={{ display: 'grid', placeItems: 'center', border: 0, borderRadius: 6, padding: 7, background: '#fff', color: '#0f172a', cursor: busy ? 'not-allowed' : 'pointer' }}
            >
              <Eye size={15} aria-hidden="true" />
            </button>
            {allowUpload && <button
              type="button"
              disabled={busy}
              onClick={onUpload}
              aria-label={`${record.document_name} солих`}
              title="Файл оруулах эсвэл солих"
              style={{ display: 'grid', placeItems: 'center', border: 0, borderRadius: 6, padding: 7, background: '#fff', color: '#0f766e', cursor: busy ? 'not-allowed' : 'pointer' }}
            >
              <Upload size={15} aria-hidden="true" />
            </button>}
            {record.document_url && (
              <a
                href={cloudinaryDownloadUrl(record.document_url, record.document_name)}
                aria-label={`${record.document_name} татах`}
                title="Файл татах"
                style={{ display: 'grid', placeItems: 'center', borderRadius: 6, padding: 7, background: '#fff', color: '#0f172a' }}
              >
                <Download size={15} aria-hidden="true" />
              </a>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={onDelete}
              aria-label={`${record.document_name} устгах`}
              title="Файлыг устгах"
              style={{ display: 'grid', placeItems: 'center', border: 0, borderRadius: 6, padding: 7, background: '#fee2e2', color: '#b91c1c', cursor: busy ? 'not-allowed' : 'pointer' }}
            >
              <Trash2 size={15} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
