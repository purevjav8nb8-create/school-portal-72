'use client';

import { useCallback, useEffect, useState } from 'react';
import type { LearningObjective, WorkbookPreview } from './learningObjectivesApi';
import { getWorkbookPreview } from './learningObjectivesApi';

interface Props {
  objective: LearningObjective;
  onClose: () => void;
}

export default function LearningObjectiveWorkbookViewer({ objective, onClose }: Props) {
  const [preview, setPreview] = useState<WorkbookPreview>();
  const [previewBusy, setPreviewBusy] = useState(true);
  const [previewError, setPreviewError] = useState('');
  const [sheetIndex, setSheetIndex] = useState(0);
  const [offset, setOffset] = useState(0);
  const [zoom, setZoom] = useState(1);

  const loadPreview = useCallback(async (nextSheet: number, nextOffset: number) => {
    setPreviewBusy(true);
    setPreviewError('');
    try {
      const result = await getWorkbookPreview(objective.id, nextSheet, nextOffset);
      setPreview(result);
      setSheetIndex(result.sheet_index);
      setOffset(result.offset);
    } catch (error) {
      setPreviewError(error instanceof Error ? error.message : 'XLSX файлыг нээж чадсангүй.');
    } finally {
      setPreviewBusy(false);
    }
  }, [objective.id]);

  useEffect(() => { void loadPreview(0, 0); }, [loadPreview]);

  return (
    <div role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }} className="xstyle-06786caad3">
      <section
        role="dialog"
        aria-modal="true"
        aria-label={`${objective.grade}-р анги ${objective.subject} суралцахуйн зорилт`}
        style={{ width: 'min(96vw, 1400px)', height: '90vh', background: '#fff', borderRadius: 12, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
      >
        <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: 16, borderBottom: '1px solid #cbd5e1' }}>
          <strong>{objective.grade}-р анги · {objective.subject} · {preview?.document_name ?? objective.document_name}</strong>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button type="button" onClick={() => setZoom((current) => Math.max(0.75, current - 0.1))} aria-label="Жижигрүүлэх">−</button>
            <span>{Math.round(zoom * 100)}%</span>
            <button type="button" onClick={() => setZoom((current) => Math.min(1.6, current + 0.1))} aria-label="Томруулах">+</button>
            <button type="button" onClick={onClose} aria-label="Цонх хаах">Хаах</button>
          </div>
        </header>
        {previewError && <p role="alert" className="xstyle-e1799de988">{previewError}</p>}
        {previewBusy ? <p style={{ padding: 16 }}>XLSX уншиж байна...</p> : preview && (
          <>
            <nav style={{ display: 'flex', gap: 8, padding: 12, overflowX: 'auto' }}>
              {preview.sheets.map((sheet, index) => (
                <button key={`${sheet.name}-${index}`} type="button" aria-pressed={sheetIndex === index} onClick={() => void loadPreview(index, 0)}>
                  {sheet.name}
                </button>
              ))}
            </nav>
            <div style={{ overflow: 'auto', flex: 1, padding: 12 }}>
              <table style={{ borderCollapse: 'collapse', minWidth: '100%', fontSize: `${14 * zoom}px` }}>
                <tbody>
                  {preview.rows.map((row, rowIndex) => (
                    <tr key={`${offset}-${rowIndex}`}>
                      {row.map((cell, cellIndex) => (
                        <td key={cellIndex} style={{ border: '1px solid #cbd5e1', padding: '7px 9px', whiteSpace: 'pre-wrap', minWidth: 90 }}>{cell}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <footer style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 12, borderTop: '1px solid #cbd5e1' }}>
              <button type="button" disabled={preview.offset === 0 || previewBusy} onClick={() => void loadPreview(sheetIndex, Math.max(0, offset - preview.limit))}>Өмнөх</button>
              <span>{offset + 1}–{Math.min(offset + preview.rows.length, preview.sheets[sheetIndex]?.row_count ?? 0)} / {preview.sheets[sheetIndex]?.row_count ?? 0} мөр</span>
              <button type="button" disabled={previewBusy || offset + preview.limit >= (preview.sheets[sheetIndex]?.row_count ?? 0)} onClick={() => void loadPreview(sheetIndex, offset + preview.limit)}>Дараах</button>
            </footer>
          </>
        )}
      </section>
    </div>
  );
}
