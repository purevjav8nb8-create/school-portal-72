import { Download, Eye, Trash2 } from 'lucide-react';
import { UploadedFile } from './LosslessCloudinaryUpload';

interface Props {
  file: UploadedFile;
  onRemove: (file: UploadedFile) => void;
}

export default function CloudinaryUploadedFile({ file, onRemove }: Props) {
  return (
    <div key={file.url} style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0, minHeight: 28, padding: '4px 6px', border: '1px solid #cbd5e1', borderRadius: 4, background: '#fff' }}>
      <a href={file.url} target="_blank" rel="noreferrer" title="Файлыг харах" aria-label={`${file.name} харах`} style={{ display: 'grid', placeItems: 'center', color: '#2563eb' }}><Eye size={13} /></a>
      <a href={file.url} target="_blank" rel="noreferrer" style={{ flex: 1, minWidth: 0, overflow: 'hidden', color: '#2563eb', fontSize: 11, textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{file.name}</a>
      <a href={file.url} download title="Файл татах" aria-label={`${file.name} татах`} style={{ display: 'grid', placeItems: 'center', color: '#2563eb' }}><Download size={13} /></a>
      <button type="button" onClick={() => onRemove(file)} title="Файлыг хасах" aria-label={`${file.name} хасах`} style={{ display: 'grid', placeItems: 'center', padding: 0, border: 0, background: 'transparent', color: '#dc2626', cursor: 'pointer' }}><Trash2 size={13} /></button>
    </div>
  );
}
