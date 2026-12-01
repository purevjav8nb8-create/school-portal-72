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
      className="xstyle-38f8a1220e">
      <section role="dialog" aria-modal="true" aria-label={`${termName} хуваарийг харах`}
        className="xstyle-9efcd5cb1c">
        <header className="xstyle-e601ed1b5e">
          <div>
            <h3 className="xstyle-41545464a7">{termName} хуваарь</h3>
            <small className="xstyle-9115531ad0">{lessons.length} хичээлийн цаг</small>
          </div>
          <div className="xstyle-dc55c765f2">
            <button type="button" onClick={onDownload} disabled={downloading} aria-label="Хуваарийг матриц загвараар татах" title="Хуваарийг матриц загвараар татах"
              className="xstyle-67aba6d0f9" style={{ "cursor": (downloading ? 'wait' : 'pointer') }}>
              <Download size={16} aria-hidden="true" />{downloading ? 'Татаж байна...' : 'Хуваарийг татах'}
            </button>
            <button type="button" onClick={onClose} aria-label="Хаах" title="Хаах"
              className="xstyle-abb77279d0">
              <X size={17} aria-hidden="true" />
            </button>
          </div>
        </header>
        <div className="xstyle-95c956f860"><SchedulePreviewTable lessons={lessons} /></div>
      </section>
    </div>
  );
}

export function SchedulePreviewIcon() {
  return <Eye size={17} aria-hidden="true" />;
}
