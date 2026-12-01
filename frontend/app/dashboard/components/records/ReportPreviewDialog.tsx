'use client';

import { X } from 'lucide-react';

type ReportData = {
  title: string;
  columns: string[];
  rows: Record<string, string | number>[];
};

interface Props {
  report?: ReportData;
  pdfUrl?: string;
  downloadLabel?: string;
  onDownload?: () => void;
  onClose: () => void;
}

export default function ReportPreviewDialog({ report, pdfUrl, downloadLabel = 'Татах', onDownload, onClose }: Props) {
  if (!report && !pdfUrl) return null;
  const reportColumns = report?.columns ?? [];

  return (
    <div
      role="presentation"
      onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}
      className="xstyle-d1656591a8"
    >
      <section role="dialog" aria-modal="true" aria-label={report?.title ?? 'PDF тайлан'} className="xstyle-76fafa435c">
        <header className="xstyle-1592fda8e7">
          <h2 className="xstyle-11afc656ce">{report?.title ?? 'PDF тайлан'}</h2>
          <div className="xstyle-5b82e434dc">
            {onDownload && <button type="button" onClick={onDownload} className="xstyle-ed3b8be847">{downloadLabel}</button>}
            <button type="button" title="Буцах" aria-label="Буцах" onClick={onClose} className="xstyle-14c41586e3">Буцах</button>
          </div>
        </header>
        <div className="xstyle-4090879333">
          {pdfUrl ? <iframe title="PDF тайлан" src={pdfUrl} className="xstyle-80c2063ccc" /> : (
            <div className="xstyle-6317a21b87">
              <table className="xstyle-bcf14e5fce">
                <thead className="xstyle-e45fcb8ec0">
                  <tr>{reportColumns.map((column) => <th key={column} className="xstyle-4827aa4d2b">{column}</th>)}</tr>
                </thead>
                <tbody>{report?.rows.map((row, index) => (
                  <tr key={index} className="xstyle-9591e1c6f2">
                    {reportColumns.map((column) => <td key={column} className="xstyle-1d26b75a15">{row[column]}</td>)}
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
