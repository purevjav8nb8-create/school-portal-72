'use client';

import { useState } from 'react';
import { FileSpreadsheet, FileText } from 'lucide-react';
import { backendBaseUrl, fetchWithAuth } from '../../../lib/backendApi';
import { supabase } from '../../../lib/supabaseClient';
import { DashboardCategory, ReportGradeBand } from '../types';
import ReportPreviewDialog from './records/ReportPreviewDialog';
import ExternalLoginLinks from './ExternalLoginLinks';



interface Props {
  unit: string;
  category: DashboardCategory;
  month: string;
  showReports?: boolean;
  showExternalLinks?: boolean;
  enableCredentialCopy?: boolean;
  gradeBand?: ReportGradeBand;
  subject?: string;
  accountEmail?: string;
}

type PreviewData = {
  title: string;
  columns: string[];
  rows: Record<string, string | number>[];
};

const apiUrl = backendBaseUrl;

export default function QuickActions({
  unit,
  category,
  month,
  showReports = true,
  showExternalLinks = true,
  enableCredentialCopy = false,
  gradeBand = 'all',
  subject = '',
  accountEmail,
}: Props) {
  const [preview, setPreview] = useState<PreviewData>();
  const [pdfUrl, setPdfUrl] = useState<string>();
  const [previewFormat, setPreviewFormat] = useState<'excel' | 'pdf'>();
  const [errorMessage, setErrorMessage] = useState('');
  const reportCategory = category === 'Сургалт' || category === 'Үнэлгээ' ? category : 'Ирц';
  const reportQuery = new URLSearchParams({
    unit: unit.trim().toUpperCase(),
    category: reportCategory,
    month,
    grade_band: gradeBand,
    subject,
  }).toString();

  const requestReport = async (path: string) => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) throw new Error('Дахин нэвтэрнэ үү.');
    const response = await fetchWithAuth(`${apiUrl}${path}`, { headers: { Authorization: `Bearer ${session.access_token}` } });
    if (!response.ok) {
      const result = await response.json();
      throw new Error(result.detail ?? 'Тайлан бэлэн болсонгүй.');
    }
    return response;
  };

  const downloadReport = async (format: 'excel' | 'pdf') => {
    setErrorMessage('');
    try {
      const response = await requestReport(`/api/reports/export/${format}?${reportQuery}`);
      const blobUrl = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = `Report_${reportCategory}_${month}.${format === 'excel' ? 'xlsx' : 'pdf'}`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
      setPreview(undefined);
      if (pdfUrl) URL.revokeObjectURL(pdfUrl);
      setPdfUrl(undefined);
      setPreviewFormat(undefined);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Тайлан татаж чадсангүй.');
    }
  };

  const previewExcel = async () => {
    setErrorMessage('');
    try {
      const response = await requestReport(`/api/reports/preview?${reportQuery}`);
      const data = await response.json();
      const rows = data.rows as Record<string, string | number>[];
      setPreview({ title: `Excel тайлан · ${data.category} · ${data.month}`, columns: rows[0] ? Object.keys(rows[0]) : [], rows });
      setPreviewFormat('excel');
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Тайлан харагдсангүй.');
    }
  };

  const previewPdf = async () => {
    setErrorMessage('');
    try {
      const response = await requestReport(`/api/reports/export/pdf?${reportQuery}&disposition=inline`);
      setPdfUrl(URL.createObjectURL(await response.blob()));
      setPreviewFormat('pdf');
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'PDF тайлан нээгдсэнгүй.');
    }
  };

  return (
    <div
      className="xstyle-9af32c91f0"
    >
      {showReports && <button
        className="xstyle-e8ec85ebba xstyle-1e09f4d34d quick-action-report"
        onClick={() => void previewExcel()}
      >
        <span className="quick-action-report-icon" aria-hidden="true"><FileSpreadsheet size={16} /></span>
        <span className="quick-action-report-label">Excel Тайлан татах</span>
      </button>}

      {showReports && <button
        className="xstyle-e8ec85ebba xstyle-b4862f538e quick-action-report"
        onClick={() => void previewPdf()}
      >
        <span className="quick-action-report-icon quick-action-report-icon-pdf" aria-hidden="true"><FileText size={16} /></span>
        <span className="quick-action-report-label">PDF Тайлан татах</span>
      </button>}
      {showReports && errorMessage && <small role="alert" className="xstyle-e1799de988">{errorMessage}</small>}
      {showExternalLinks && <ExternalLoginLinks enableCredentialCopy={enableCredentialCopy} accountEmail={accountEmail} />}
      <ReportPreviewDialog
        report={preview}
        pdfUrl={pdfUrl}
        downloadLabel={previewFormat === 'pdf' ? 'PDF татах' : 'XLSX татах'}
        onDownload={previewFormat ? () => void downloadReport(previewFormat) : undefined}
        onClose={() => {
          setPreview(undefined);
          if (pdfUrl) URL.revokeObjectURL(pdfUrl);
          setPdfUrl(undefined);
          setPreviewFormat(undefined);
        }}
      />

    </div>
  );
}
