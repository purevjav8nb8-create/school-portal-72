'use client';

import LosslessCloudinaryUpload, { UploadedFile } from '../../../../components/LosslessCloudinaryUpload';
import FileAttachmentActions from './FileAttachmentActions';
import type { AnnouncementAttachment } from './attachmentTypes';

export { isPdfAttachment } from './attachmentTypes';
export type { AnnouncementAttachment } from './attachmentTypes';

interface Props {
  attachments: AnnouncementAttachment[];
  onChange: React.Dispatch<React.SetStateAction<AnnouncementAttachment[]>>;
  resetKey?: string | number;
}

const allowedFormats = ['png', 'jpg', 'jpeg', 'webp', 'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx'];

export default function AnnouncementAttachments({ attachments, onChange, resetKey }: Props) {
  return (
    <div className="xstyle-527b1a1e27">
      <LosslessCloudinaryUpload
        label="Зураг, PDF эсвэл Office файл хавсаргах"
        formats={allowedFormats}
        multiple
        maxFiles={10}
        resetKey={resetKey}
        onUploaded={(attachment: UploadedFile) => onChange((current) => [...current, attachment])}
      />
      {attachments.map((attachment, index) => (
        <div key={attachment.url} className="xstyle-cb97f57098">
          <FileAttachmentActions attachment={attachment} />
          <button type="button" onClick={() => onChange((current) => current.filter((_, itemIndex) => itemIndex !== index))}>Хасах</button>
        </div>
      ))}
    </div>
  );
}
