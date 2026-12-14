'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { getProgramPlanWorkbookPreview } from './adminReviewApi';
import type { WorkbookCellStyle, WorkbookPreview } from './adminReviewApi';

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

function workbookBorder(side: { style: string; color: string | null } | undefined) {
  if (!side?.style) return '1px solid #cbd5e1';
  const style = side.style.toLowerCase();
  const width = style.includes('thick') ? 3 : style.includes('medium') || style === 'double' ? 2 : 1;
  const line = style.includes('dash') ? 'dashed' : style.includes('dot') ? 'dotted' : style === 'double' ? 'double' : 'solid';
  return `${width}px ${line} ${side.color ?? '#64748b'}`;
}

function workbookCellStyle(cellStyle: WorkbookCellStyle | undefined, zoom: number) {
  const font = cellStyle?.font;
  const alignment = cellStyle?.alignment;
  const border = cellStyle?.border;
  const textRotation = alignment?.text_rotation ?? 0;
  return {
    borderTop: workbookBorder(border?.top),
    borderRight: workbookBorder(border?.right),
    borderBottom: workbookBorder(border?.bottom),
    borderLeft: workbookBorder(border?.left),
    backgroundColor: cellStyle?.fill ?? undefined,
    color: font?.color ?? undefined,
    fontFamily: font?.name ?? undefined,
    fontSize: font?.size ? `${font.size * zoom}px` : undefined,
    fontWeight: font?.bold ? 700 : undefined,
    fontStyle: font?.italic ? 'italic' : undefined,
    textDecoration: font?.underline ? 'underline' : undefined,
    textAlign: alignment?.horizontal === 'center' || alignment?.horizontal === 'centerContinuous'
      ? 'center'
      : alignment?.horizontal === 'right'
        ? 'right'
        : 'left',
    verticalAlign: alignment?.vertical === 'center'
      ? 'middle'
      : alignment?.vertical === 'bottom'
        ? 'bottom'
        : 'top',
    whiteSpace: 'pre-wrap',
    overflowWrap: 'anywhere',
    writingMode: textRotation > 0 ? 'vertical-rl' : undefined,
    paddingLeft: alignment?.indent ? `${alignment.indent * 3}px` : '4px',
  } as const;
}

export default function ProgramPlanWorkbookPreview({
  userId,
  planId,
  onClose,
}: Props) {
  const [preview, setPreview] = useState<WorkbookPreview>();
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [sheetIndex, setSheetIndex] = useState(0);
  const [offset, setOffset] = useState(0);
  const [zoom, setZoom] = useState(1);

  const loadPreview = useCallback(async (sheet: number, nextOffset: number) => {
    setBusy(true);
    setError('');
    try {
      const result = await getProgramPlanWorkbookPreview(userId, planId, sheet, nextOffset);
      setPreview(result);
      setSheetIndex(result.sheet_index);
      setOffset(result.offset);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'XLSX файлыг нээж чадсангүй.');
    } finally {
      setBusy(false);
    }
  }, [planId, userId]);

  useEffect(() => { void loadPreview(0, 0); }, [loadPreview]);

  const activeSheet = preview?.sheets[sheetIndex];
  const rowNumbers = activeSheet?.row_numbers ?? [];
  const pageStart = rowNumbers[offset] ?? 1;
  const pageEnd = rowNumbers[offset + (preview?.rows.length ?? 0) - 1] ?? pageStart;
  const visibleMerges = (activeSheet?.merged_cells ?? []).filter((merge) =>
    merge.min_row >= pageStart && merge.max_row <= pageEnd,
  );
  const columnWidths = activeSheet?.column_widths ?? [];
  const tableWidth = columnWidths.reduce((total, width) => total + Math.max(30, Math.round(width * 7 + 5)), 0);

  return (
    <div
      role="presentation"
      onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}
      className="xstyle-06786caad3"
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label="Хөтөлбөр, төлөвлөгөөний хүснэгт"
        style={{ width: 'min(96vw, 1400px)', height: '90vh', background: '#fff', borderRadius: 12, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
      >
        <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: 16, borderBottom: '1px solid #cbd5e1' }}>
          <strong>Хөтөлбөр, төлөвлөгөөний хүснэгт</strong>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button type="button" onClick={() => setZoom((current) => Math.max(0.75, current - 0.1))} aria-label="Жижигрүүлэх">−</button>
            <span>{Math.round(zoom * 100)}%</span>
            <button type="button" onClick={() => setZoom((current) => Math.min(1.6, current + 0.1))} aria-label="Томруулах">+</button>
            <button type="button" onClick={onClose} aria-label="Цонх хаах">Хаах</button>
          </div>
        </header>
        {error && <p role="alert" className="xstyle-e1799de988">{error}</p>}
        {busy ? <p style={{ padding: 16 }}>XLSX уншиж байна...</p> : preview && activeSheet ? (
          <>
            <nav style={{ display: 'flex', gap: 8, padding: 12, overflowX: 'auto' }}>
              {preview.sheets.map((sheet, index) => (
                <button key={`${sheet.name}-${index}`} type="button" aria-pressed={sheetIndex === index} onClick={() => void loadPreview(index, 0)}>
                  {sheet.name}
                </button>
              ))}
            </nav>
            <div style={{ overflow: 'auto', flex: 1, padding: 12 }}>
              <table style={{ borderCollapse: 'collapse', minWidth: `${Math.max(tableWidth, 100)}px`, tableLayout: 'fixed', fontSize: `${14 * zoom}px` }}>
                <colgroup>
                  {Array.from({ length: activeSheet?.column_count ?? 0 }, (_, index) => {
                    const width = columnWidths[index] ?? 8.43;
                    return <col key={index} style={{ width: `${Math.max(30, Math.round(width * 7 + 5))}px` }} />;
                  })}
                </colgroup>
                <tbody>
                  {preview.rows.map((row, rowIndex) => (
                    <tr
                      key={`${offset}-${rowIndex}`}
                      style={{
                        height: activeSheet.row_heights?.[offset + rowIndex] == null
                          ? undefined
                          : `${Math.round((activeSheet.row_heights?.[offset + rowIndex] ?? 0) * 96 / 72)}px`,
                      }}
                    >
                      {Array.from({ length: activeSheet?.column_count ?? row.length }, (_, cellIndex) => {
                        const absoluteRow = rowNumbers[offset + rowIndex] ?? offset + rowIndex + 1;
                        const absoluteColumn = cellIndex + 1;
                        const merge = visibleMerges.find((item) =>
                          absoluteRow >= item.min_row
                          && absoluteRow <= item.max_row
                          && absoluteColumn >= item.min_col
                          && absoluteColumn <= item.max_col,
                        );
                        if (merge && (absoluteRow !== merge.min_row || absoluteColumn !== merge.min_col)) return null;
                        const styleId = activeSheet.cell_style_ids?.[offset + rowIndex]?.[cellIndex];
                        const cellStyle = styleId === undefined ? undefined : activeSheet.styles?.[String(styleId)];
                        return (
                          <td
                            key={cellIndex}
                            colSpan={merge ? merge.max_col - merge.min_col + 1 : undefined}
                            rowSpan={merge ? merge.max_row - merge.min_row + 1 : undefined}
                            style={workbookCellStyle(cellStyle, zoom)}
                          >
                            {row[cellIndex] ?? ''}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <footer style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 12, borderTop: '1px solid #cbd5e1' }}>
              <button type="button" disabled={preview.offset === 0 || busy} onClick={() => void loadPreview(sheetIndex, Math.max(0, offset - preview.limit))}>Өмнөх</button>
              <span>{offset + 1}–{Math.min(offset + preview.rows.length, preview.sheets[sheetIndex]?.row_count ?? 0)} / {preview.sheets[sheetIndex]?.row_count ?? 0} мөр</span>
              <button type="button" disabled={busy || offset + preview.limit >= (preview.sheets[sheetIndex]?.row_count ?? 0)} onClick={() => void loadPreview(sheetIndex, offset + preview.limit)}>Дараах</button>
            </footer>
          </>
        ) : preview ? <p role="status" style={{ padding: 16 }}>Хүснэгтийн хуудас олдсонгүй.</p> : null}
      </section>
    </div>
  );
}
