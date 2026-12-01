'use client';

import { Download, Eye, X } from 'lucide-react';
import type { SchedulePreviewLesson } from './schoolScheduleApi';
import SchedulePreviewTable from './SchedulePreviewTable';

interface Props {
  open: boolean;
  termName: string;
  lessons: SchedulePreviewLesson[];
  onDownload: () => void;
  downloading?: boolean;
  onClose: () => void;
}

export default function SchedulePreviewModal({ open, termName, lessons, onDownload, downloading = false, onClose }: Props) {
  if (!open) return null;
  return (
    <div role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}
      style={{ position: 'fixed', inset: 0, zIndex: 80, display: 'grid', placeItems: 'center', padding: 18, background: 'rgba(15,23,42,.48)' }}>
      <section role="dialog" aria-modal="true" aria-label={`${termName} хуваарийг харах`}
        style={{ width: 'min(980px, 96vw)', maxHeight: '82vh', display: 'grid', gridTemplateRows: 'auto 1fr', borderRadius: 14, background: '#fff', boxShadow: '0 24px 70px rgba(15,23,42,.32)', overflow: 'hidden' }}>
        <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '14px 16px', borderBottom: '1px solid #e2e8f0' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: 16 }}>{termName} хуваарь</h3>
            <small style={{ color: '#64748b' }}>{lessons.length} хичээлийн цаг</small>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button type="button" onClick={onDownload} disabled={downloading} aria-label="Хуваарийг матриц загвараар татах" title="Хуваарийг матриц загвараар татах"
              style={{ minHeight: 34, padding: '7px 10px', display: 'inline-flex', alignItems: 'center', gap: 6, border: '1px solid #bfdbfe', borderRadius: 8, background: '#eff6ff', color: '#1d4ed8', cursor: downloading ? 'wait' : 'pointer', fontWeight: 700, fontSize: 12 }}>
              <Download size={16} aria-hidden="true" />{downloading ? 'Татаж байна...' : 'Хуваарийг татах'}
            </button>
            <button type="button" onClick={onClose} aria-label="Хаах" title="Хаах"
              style={{ width: 34, height: 34, display: 'grid', placeItems: 'center', border: '1px solid #dbe3ee', borderRadius: 8, background: '#fff', color: '#334155', cursor: 'pointer' }}>
              <X size={17} aria-hidden="true" />
            </button>
          </div>
        </header>
        <div style={{ overflow: 'auto', padding: 12 }}><SchedulePreviewTable lessons={lessons} /></div>
      </section>
    </div>
  );
}

export function SchedulePreviewIcon() {
  return <Eye size={17} aria-hidden="true" />;
}
