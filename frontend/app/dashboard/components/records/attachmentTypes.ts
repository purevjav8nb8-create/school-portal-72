export type AnnouncementAttachment = {
  name: string;
  url: string;
  file_type: 'image' | 'document';
};

export function isPdfAttachment(attachment: Pick<AnnouncementAttachment, 'name' | 'url'>) {
  return /\.pdf(?:$|[?#])/i.test(attachment.name) || /\.pdf(?:$|[?#])/i.test(attachment.url);
}
