'use client';

import { ReactNode } from 'react';
import { FileText } from 'lucide-react';
import FileAttachmentActions from './FileAttachmentActions';
import { AnnouncementAttachment, isPdfAttachment } from './AnnouncementAttachments';
import { formatTeacherName } from '../../utils/teacherName';

interface Props {
  label: string;
  title: string;
  description?: string;
  metadata?: string;
  date?: string;
  author?: string;
  status?: string;
  imageUrl?: string;
  attachments?: AnnouncementAttachment[];
  action?: ReactNode;
  unread?: boolean;
}

function formatDate(value: string) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return new Date(`${value}T00:00:00`).toLocaleDateString('mn-MN');
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('mn-MN');
}

export default function RecordFeedCard({
  label,
  title,
  description,
  metadata,
  date,
  author,
  status,
  imageUrl,
  attachments = [],
  action,
  unread = false,
}: Props) {
  const preview = imageUrl
    ? { name: 'Зураг', url: imageUrl, file_type: 'image' as const }
    : attachments.find((attachment) => attachment.file_type === 'image' && !isPdfAttachment(attachment));
  const pdfPreview = attachments.filter(isPdfAttachment);
  const previewPdf = !preview ? pdfPreview[0] : undefined;
  const otherPdfPreviews = previewPdf ? pdfPreview.slice(1) : pdfPreview;
  const otherAttachments = attachments.filter((attachment) =>
    attachment.url !== preview?.url && attachment.url !== previewPdf?.url && !pdfPreview.includes(attachment),
  );

  return (
    <article className="xstyle-8be7060d77" style={{ "fontWeight": (unread ? 600 : 400) }}>
      <div className="xstyle-a7721a21c2">
        {preview
          ? <FileAttachmentActions attachment={preview} inlinePreview previewWidth={96} previewHeight={68} />
          : previewPdf
            ? <FileAttachmentActions attachment={previewPdf} inlinePreview previewWidth={96} previewHeight={68} />
          : <FileText size={28} />}
      </div>
      <div className="xstyle-7ea2042b69">
        <small className="xstyle-5a57910299">{label}</small>
        <h3 className="xstyle-92f8808899" title={title} style={{ "fontWeight": (unread ? 700 : 400) }}>{title}</h3>
        {description && <p className="xstyle-8f3d19697f">{description}</p>}
        {metadata && <p className="xstyle-f49b99f170">{metadata}</p>}
        {status && <span className="xstyle-6a9e63d981" style={{ "fontWeight": (unread ? 700 : 400) }}>{status}</span>}
        {otherPdfPreviews.length > 0 && <div className="xstyle-c504320822">
          {otherPdfPreviews.map((attachment) => <FileAttachmentActions key={attachment.url} attachment={attachment} inlinePreview previewWidth={144} previewHeight={100} />)}
        </div>}
        {otherAttachments.length > 0 && <div className="xstyle-0d090c8bd9">
          {otherAttachments.map((attachment) => <FileAttachmentActions key={attachment.url} attachment={attachment} showName={false} />)}
        </div>}
        <div className="xstyle-010c19df50">
          {(date || author) && <small className="xstyle-9115531ad0">{date ? formatDate(date) : ''}{date && author ? ' · ' : ''}{author ? formatTeacherName(author) : ''}</small>}
          {action}
        </div>
      </div>
    </article>
  );
}
