import { Download, Eye, Trash2 } from 'lucide-react';
import { UploadedFile } from './LosslessCloudinaryUpload';

interface Props {
  file: UploadedFile;
  onRemove: (file: UploadedFile) => void;
}

export default function CloudinaryUploadedFile({ file, onRemove }: Props) {
  return (
    <div key={file.url} className="xstyle-4e0c38811d">
      <a href={file.url} target="_blank" rel="noreferrer" title="Файлыг харах" aria-label={`${file.name} харах`} className="xstyle-57fb98e2e8"><Eye size={13} /></a>
      <a href={file.url} target="_blank" rel="noreferrer" className="xstyle-4aa58caa2e">{file.name}</a>
      <a href={file.url} download title="Файл татах" aria-label={`${file.name} татах`} className="xstyle-57fb98e2e8"><Download size={13} /></a>
      <button type="button" onClick={() => onRemove(file)} title="Файлыг хасах" aria-label={`${file.name} хасах`} className="xstyle-d9dffbf0b3"><Trash2 size={13} /></button>
    </div>
  );
}
