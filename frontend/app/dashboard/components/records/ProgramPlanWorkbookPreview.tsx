'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { getProgramPlanWorkbookPreview } from './adminReviewApi';
import type { WorkbookPreview } from './adminReviewApi';
import WorkbookPreviewDialog, { workbookCellStyle } from './WorkbookPreviewDialog';
import type { WorkbookPreviewLoader } from './WorkbookPreviewDialog';

interface Props {
  userId: string;
  planId: string;
  onClose: () => void;
}

export function ProgramPlanWorkbookThumbnail({ userId, planId }: { userId: string; planId: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [preview, setPreview] = useState<WorkbookPreview>();
  const [error, setError] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    if (!('IntersectionObserver' in window)) {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setVisible(true);
        observer.disconnect();
      }
    }, { rootMargin: '120px' });
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!visible) return;
    let active = true;
    getProgramPlanWorkbookPreview(userId, planId, 0, 0, 8)
      .then((result) => { if (active) setPreview(result); })
      .catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [planId, userId, visible]);

  const rows = preview?.rows.slice(0, 7) ?? [];
  const thumbnailSheet = preview?.sheets[0];
  const columnCount = Math.min(thumbnailSheet?.column_count ?? 5, 8);

  return (
    <div ref={containerRef} className="plan-review-workbook-thumbnail" aria-label="XLSX хүснэгтийн жижиг харагдац">
      {rows.length ? (
        <table aria-hidden="true">
          <tbody>
            {rows.map((row, rowIndex) => (
              <tr key={rowIndex}>
                {Array.from({ length: columnCount }, (_, columnIndex) => (
                  <td
                    key={columnIndex}
                    style={workbookCellStyle(
                      thumbnailSheet?.styles?.[String(thumbnailSheet.cell_style_ids?.[rowIndex]?.[columnIndex])],
                      0.35,
                    )}
                  >
                    {row[columnIndex] ?? ''}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      ) : error ? (
        <span title="XLSX урьдчилан харах боломжгүй">XLSX</span>
      ) : (
        <div aria-hidden="true" className="plan-review-workbook-loading" />
      )}
    </div>
  );
}

export default function ProgramPlanWorkbookPreview({ userId, planId, onClose }: Props) {
  const loadPreview = useCallback<WorkbookPreviewLoader>(
    (sheet, offset) => getProgramPlanWorkbookPreview(userId, planId, sheet, offset),
    [planId, userId],
  );

  return (
    <WorkbookPreviewDialog
      title="Хөтөлбөр, төлөвлөгөөний хүснэгт"
      onClose={onClose}
      loadPreview={loadPreview}
    />
  );
}
