'use client';

import { useCallback, useState } from 'react';
import type { ReactNode } from 'react';
import { Download, Eye, FileText, X } from 'lucide-react';
import { isPdfAttachment } from './attachmentTypes';
import type { AnnouncementAttachment } from './attachmentTypes';
import { cloudinaryDownloadUrl, cloudinaryPdfPreview, normalizeCloudinaryUrl } from './cloudinaryUrls';
import { getAttachmentWorkbookPreview } from './adminReviewApi';
import WorkbookPreviewDialog from './WorkbookPreviewDialog';
import type { WorkbookPreviewLoader } from './WorkbookPreviewDialog';
import DocxPreviewDialog from './DocxPreviewDialog';

interface Props {
  attachment: AnnouncementAttachment;
  inlinePreview?: boolean;
  showName?: boolean;
  previewWidth?: number;
  previewHeight?: number;
  onViewed?: () => void;
  onExcelPreview?: () => void;
  inlinePreviewContent?: ReactNode;
}

function fitPdfUrl(url: string) {
  return `${url.split('#', 1)[0]}#view=FitH&zoom=page-fit`;
}

function AttachmentPreviewDialog({
  attachment,
  previewUrl,
  isImage,
  isPdfPreviewImage,
  onPreviewError,
  onClose,
}: {
  attachment: AnnouncementAttachment;
  previewUrl: string;
  isImage: boolean;
  isPdfPreviewImage: boolean;
  onPreviewError: () => void;
  onClose: () => void;
}) {
  return (
    <div role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }} className="xstyle-06786caad3">
      <section role="dialog" aria-modal="true" aria-label={attachment.name} className="xstyle-e9d31bc5fd">
        <header className="xstyle-e856cfb859">
          <strong>{attachment.name}</strong>
          <button type="button" title="Хаах" aria-label="Хаах" onClick={onClose} className="xstyle-63682c6212"><X size={18} /></button>
        </header>
        <div className="xstyle-6e33c02c0a">
          {isImage || isPdfPreviewImage
            ? <img src={previewUrl} alt={attachment.name} onError={() => { if (isPdfPreviewImage) onPreviewError(); }} className="xstyle-5e43ad1b9f" />
            : <iframe title={attachment.name} src={fitPdfUrl(previewUrl)} className="xstyle-572574bd86" />}
        </div>
      </section>
    </div>
  );
}

export default function FileAttachmentActions({
  attachment,
  inlinePreview = false,
  showName = true,
  previewWidth = 220,
  previewHeight = 110,
  onViewed,
  onExcelPreview,
  inlinePreviewContent,
}: Props) {
  const [open, setOpen] = useState(false);
  const [openWorkbookPreview, setOpenWorkbookPreview] = useState(false);
  const [openDocxPreview, setOpenDocxPreview] = useState(false);
  const [previewFailed, setPreviewFailed] = useState(false);
  const isExcel = /\.xlsx?(?:$|[?#])/i.test(attachment.name) || /\.xlsx?(?:$|[?#])/i.test(attachment.url);
  const isXlsx = /\.xlsx(?:$|[?#])/i.test(attachment.name) || /\.xlsx(?:$|[?#])/i.test(attachment.url);
  const isWord = /\.docx?(?:$|[?#])/i.test(attachment.name) || /\.docx?(?:$|[?#])/i.test(attachment.url);
  const isOtherOfficeFile = /\.(?:docx?|pptx?)(?:$|[?#])/i.test(attachment.name) || /\.(?:docx?|pptx?)(?:$|[?#])/i.test(attachment.url);
  const isPdf = !isExcel && !isOtherOfficeFile && (isPdfAttachment(attachment) || attachment.file_type === 'document');
  const isImage = attachment.file_type === 'image' && !isPdf;
  const canPreview = isImage || isPdf;
  const canPreviewExcel = (isExcel && !!onExcelPreview) || isXlsx;
  const canPreviewDocx = isWord;
  const originalPreviewUrl = normalizeCloudinaryUrl(attachment.url);
  const cloudinaryPreviewUrl = isPdf ? cloudinaryPdfPreview(originalPreviewUrl) : originalPreviewUrl;
  const previewUrl = isPdf && previewFailed ? originalPreviewUrl : cloudinaryPreviewUrl;
  const downloadUrl = cloudinaryDownloadUrl(attachment.url, attachment.name);
  const isPdfPreviewImage = isPdf && !previewFailed && cloudinaryPreviewUrl.includes('/pg_1,f_jpg/');
  const loadWorkbookPreview = useCallback<WorkbookPreviewLoader>(
    (sheet, offset) => getAttachmentWorkbookPreview(attachment.url, sheet, offset),
    [attachment.url],
  );
  const previewDialog = open && canPreview && <AttachmentPreviewDialog
    attachment={attachment}
    previewUrl={previewUrl}
    isImage={isImage}
    isPdfPreviewImage={isPdfPreviewImage}
    onPreviewError={() => setPreviewFailed(true)}
    onClose={() => setOpen(false)}
  />;

  if (inlinePreview && isExcel && inlinePreviewContent !== undefined) {
    return (
      <div className="xstyle-f9092ed7bf" style={{ width: previewWidth, height: previewHeight }}>
        <div className="plan-review-workbook-thumbnail">{inlinePreviewContent}</div>
        <div className="xstyle-352db9d08c">
          <button type="button" onClick={(event) => {
            event.stopPropagation();
            onViewed?.();
            if (onExcelPreview) onExcelPreview();
            else if (isXlsx) setOpenWorkbookPreview(true);
          }} aria-label={`${attachment.name} харах`} title="Файлыг харах" className="xstyle-70c6c589cf"><Eye size={14} /></button>
          <a href={downloadUrl} onClick={(event) => { event.stopPropagation(); onViewed?.(); }} aria-label={`${attachment.name} татах`} title="Файл татах" className="xstyle-70c6c589cf"><Download size={14} /></a>
        </div>
        {openWorkbookPreview && <WorkbookPreviewDialog
          title={attachment.name}
          onClose={() => setOpenWorkbookPreview(false)}
          loadPreview={loadWorkbookPreview}
        />}
      </div>
    );
  }

  if (inlinePreview && canPreview) {
    return (
      <>
        <div className="xstyle-f9092ed7bf" style={{ "width": (previewWidth), "height": (previewHeight) }}>
          {isImage || isPdfPreviewImage
            ? <img
              src={previewUrl}
              alt={attachment.name}
              onError={() => { if (isPdfPreviewImage) setPreviewFailed(true); }}
              className="xstyle-3af15fbde3" style={{ "objectFit": (isImage ? 'cover' : 'contain') }}
            />
            : isPdf
              ? <iframe title={`${attachment.name} preview`} src={fitPdfUrl(previewUrl)} className="xstyle-cc52e216bd" />
              : <div aria-hidden="true" className="xstyle-9fdaf61f81"><FileText size={28} /></div>}
          <div className="xstyle-352db9d08c">
            <button type="button" onClick={(event) => { event.stopPropagation(); onViewed?.(); setOpen(true); }} aria-label={`${attachment.name} харах`} title="Файлыг харах" className="xstyle-70c6c589cf"><Eye size={14} /></button>
            <a href={downloadUrl} onClick={(event) => { event.stopPropagation(); onViewed?.(); }} aria-label={`${attachment.name} татах`} title="Файл татах" className="xstyle-70c6c589cf"><Download size={14} /></a>
          </div>
        </div>
        {previewDialog}
      </>
    );
  }

  return (
    <>
      <div className="xstyle-ea33a49f6a">
        {showName && <span>{attachment.name}</span>}
        {(canPreview || canPreviewExcel || canPreviewDocx) && (
          <button type="button" title="Файлыг харах" aria-label={`${attachment.name} харах`} onClick={() => {
            onViewed?.();
            if (isExcel && onExcelPreview) onExcelPreview();
            else if (isXlsx) setOpenWorkbookPreview(true);
            else if (isWord) setOpenDocxPreview(true);
            else setOpen(true);
          }} className="xstyle-70c6c589cf">
            <Eye size={16} />
          </button>
        )}
        <a href={downloadUrl} onClick={onViewed} title="Файл татах" aria-label={`${attachment.name} татах`} className="xstyle-70c6c589cf">
          <Download size={16} />
        </a>
      </div>
      {previewDialog}
      {openWorkbookPreview && <WorkbookPreviewDialog
        title={attachment.name}
        onClose={() => setOpenWorkbookPreview(false)}
        loadPreview={loadWorkbookPreview}
      />}
      {openDocxPreview && <DocxPreviewDialog
        name={attachment.name}
        url={attachment.url}
        onClose={() => setOpenDocxPreview(false)}
      />}
    </>
  );
}
