'use client';

import { Download, Eye, FileSpreadsheet, Trash2 } from 'lucide-react';
import type { LearningObjective } from './learningObjectivesApi';
import { cloudinaryDownloadUrl } from './cloudinaryUrls';

interface Props {
  record: LearningObjective;
  busy: boolean;
  onView: () => void;
  onDelete: () => void;
}

export default function LearningObjectiveFileCard({ record, busy, onView, onDelete }: Props) {
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      <div style={{
        position: 'relative',
        minHeight: 98,
        padding: '14px 74px 14px 58px',
        border: '1px solid #dbe3ec',
        borderRadius: 9,
        background: 'linear-gradient(135deg, #ffffff, #f1f5f9)',
        boxShadow: '0 2px 6px rgba(15, 23, 42, 0.06)',
      }}>
        <FileSpreadsheet size={34} aria-hidden="true" style={{ position: 'absolute', left: 14, top: 16, color: '#15803d' }} />
        <div style={{
          position: 'absolute',
          top: 8,
          right: 8,
          display: 'flex',
          gap: 5,
          padding: 4,
          borderRadius: 8,
          background: 'rgba(255, 255, 255, 0.78)',
          boxShadow: '0 1px 5px rgba(15, 23, 42, 0.12)',
        }}>
          <button
            type="button"
            disabled={busy}
            onClick={onView}
            aria-label={`${record.document_name} харах`}
            title="Файлыг харах"
            style={{ opacity: 0.76, display: 'grid', placeItems: 'center', border: 0, borderRadius: 6, padding: 7, background: '#e2e8f0', color: '#0f172a', cursor: busy ? 'not-allowed' : 'pointer' }}
          >
            <Eye size={16} aria-hidden="true" />
          </button>
          {record.document_url && (
            <a
              href={cloudinaryDownloadUrl(record.document_url, record.document_name)}
              aria-label={`${record.document_name} татах`}
              title="Файл татах"
              style={{ opacity: 0.76, display: 'grid', placeItems: 'center', borderRadius: 6, padding: 7, background: '#e2e8f0', color: '#0f172a' }}
            >
              <Download size={16} aria-hidden="true" />
            </a>
          )}
        </div>
        <small style={{ display: 'block', marginBottom: 5, color: '#475569', fontWeight: 700 }}>XLSX ФАЙЛ</small>
        <span title={record.document_name} style={{ display: 'block', overflowWrap: 'anywhere', fontWeight: 600, fontSize: 13 }}>{record.document_name}</span>
      </div>
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button type="button" disabled={busy} onClick={onDelete} className="xstyle-d1803029a8">
          <Trash2 size={14} aria-hidden="true" /> Устгах
        </button>
      </div>
    </div>
  );
}
