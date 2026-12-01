'use client';

import { useState } from 'react';
import FileAttachmentActions from './FileAttachmentActions';
import { AnnouncementAttachment, isPdfAttachment } from './AnnouncementAttachments';
import { formatTeacherName } from '../../utils/teacherName';
import { DashboardCategory } from '../../types';

export type Announcement = {
  id: string;
  type: 'announcement' | 'achievement';
  title: string;
  body: string;
  createdAt: string;
  author: string;
  attachments: AnnouncementAttachment[];
  review_status?: 'pending' | 'approved' | 'rejected';
  target_units?: string[];
  kind?: 'Мэдээлэл' | 'Зар';
  info_type?: 'Амжилт' | 'Оролцоо' | 'Олимпиад' | 'Уралдаан, тэмцээн';
};

interface Props {
  announcements: Announcement[];
  notificationCategory?: DashboardCategory;
  unreadNotificationKeys?: ReadonlySet<string>;
  onItemViewed?: (id: string) => void;
}

export default function AnnouncementFeed({
  announcements,
  notificationCategory,
  unreadNotificationKeys = new Set(),
  onItemViewed,
}: Props) {
  const [selected, setSelected] = useState<Announcement | null>(null);

  return (
    <>
      {announcements.length === 0 ? <p>Одоогоор зар алга.</p> : (
        <div className="xstyle-527b1a1e27">
          {announcements.map((announcement) => (
            <article key={announcement.id} onClick={() => {
              onItemViewed?.(announcement.id);
              setSelected(announcement);
            }} className="xstyle-4d9d621140" style={{ "fontWeight": (notificationCategory && unreadNotificationKeys.has(`${notificationCategory}:${announcement.id}`) ? 600 : 400) }}>
              {announcement.attachments?.filter((attachment) => attachment.file_type === 'image' && !isPdfAttachment(attachment)).slice(0, 1).map((attachment) => (
                <div key={attachment.url} className="xstyle-34174da889">
                  <FileAttachmentActions attachment={attachment} inlinePreview previewWidth={96} previewHeight={68} />
                </div>
              ))}
              <div className="xstyle-7ea2042b69">
                <small style={{ "color": (announcement.type === 'achievement' ? '#047857' : 'var(--school-primary)') }}>
                  {announcement.kind === 'Мэдээлэл' ? announcement.info_type ?? 'Мэдээлэл' : 'Зар'}
                </small>
                <h3 className="xstyle-92f8808899" style={{ "fontWeight": (notificationCategory && unreadNotificationKeys.has(`${notificationCategory}:${announcement.id}`) ? 700 : 400) }}>{announcement.title}</h3>
                <p className="xstyle-8f3d19697f">{announcement.body}</p>
                <div className="xstyle-a29883c8b5">
                  {announcement.attachments?.filter((attachment) => attachment.file_type !== 'image' || isPdfAttachment(attachment)).map((attachment) =>
                    isPdfAttachment(attachment)
                      ? <FileAttachmentActions key={attachment.url} attachment={attachment} inlinePreview previewWidth={144} previewHeight={100} />
                      : <FileAttachmentActions key={attachment.url} attachment={attachment} showName={false} />,
                  )}
                </div>
                <small className="xstyle-9115531ad0">{new Date(announcement.createdAt).toLocaleString('mn-MN')} · {formatTeacherName(announcement.author)}</small>
              </div>
            </article>
          ))}
        </div>
      )}
      {selected && <div role="presentation" onMouseDown={(event) => event.target === event.currentTarget && setSelected(null)} className="xstyle-1d370b785b">
        <section role="dialog" aria-modal="true" className="xstyle-3403ea89f4">
          <header className="xstyle-f174693fe8"><h2 className="xstyle-7c9528ae61">{selected.title}</h2><button type="button" onClick={() => setSelected(null)} aria-label="Цонх хаах" className="xstyle-497cc4f71c">×</button></header>
          <p className="xstyle-1c09890900">{selected.body}</p>
          {selected.attachments?.filter((attachment) => attachment.file_type === 'image' && !isPdfAttachment(attachment)).map((attachment) => <img key={attachment.url} src={attachment.url} alt={attachment.name} className="xstyle-4dad98a9a8" />)}
          <div className="xstyle-f56f87aa05">{selected.attachments?.filter((attachment) => attachment.file_type !== 'image' || isPdfAttachment(attachment)).map((attachment) => <FileAttachmentActions key={attachment.url} attachment={attachment} />)}</div>
          <small className="xstyle-9115531ad0">{formatTeacherName(selected.author)} · {new Date(selected.createdAt).toLocaleString('mn-MN')}</small>
        </section>
      </div>}
    </>
  );
}
