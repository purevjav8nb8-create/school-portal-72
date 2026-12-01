'use client';

import LosslessCloudinaryUpload from '../../../../components/LosslessCloudinaryUpload';
import { ApprovalAssets } from './adminReviewTypes';

interface Props {
  open: boolean;
  assets: ApprovalAssets;
  saving: boolean;
  onChange: (assets: ApprovalAssets) => void;
  onClose: () => void;
  onSave: () => void;
}

export default function ApprovalAssetsDialog({
  open,
  assets,
  saving,
  onChange,
  onClose,
  onSave,
}: Props) {
  if (!open) return null;

  return (
    <div role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }} className="xstyle-c2118e9ef5">
      <section role="dialog" aria-modal="true" aria-label="Гарын үсэг, тамганы тохиргоо" className="xstyle-86a15565e1">
        <h3 className="xstyle-5f552f150b">Гарын үсэг, тамганы тохиргоо</h3>
        <AssetUpload label="Гарын үсэг (PNG/JPG)" url={assets.signature_url} onUploaded={(url) => onChange({ ...assets, signature_url: url })} />
        <AssetUpload label="Тамга (PNG/JPG)" url={assets.stamp_url} onUploaded={(url) => onChange({ ...assets, stamp_url: url })} />
        {assets.composite_url && (
          <div className="xstyle-fb2b6ae311">
            <p className="xstyle-fde8f7ab34">Хадгалсан нэгтгэсэн PNG</p>
            <a href={assets.composite_url} target="_blank" rel="noreferrer" aria-label="Нэгтгэсэн гарын үсэг, тамганы PNG файлыг нээх">
              <img src={assets.composite_url} alt="Нэгтгэсэн гарын үсэг, тамга" className="xstyle-3cbef950c1" />
            </a>
            <a href={assets.composite_url} target="_blank" rel="noreferrer" className="xstyle-1a867bf34a">PNG файлыг нээх</a>
          </div>
        )}
        <div className="xstyle-84025fa29e">
          <button type="button" onClick={onClose} className="xstyle-85fb5223fc">Болих</button>
          <button type="button" disabled={saving || !assets.signature_url || !assets.stamp_url} onClick={onSave} className="xstyle-d236c6b83e" style={{ "background": (saving ? '#94a3b8' : 'var(--school-primary)'), "cursor": (saving ? 'wait' : 'pointer') }}>
            {saving ? 'Хадгалж байна...' : 'Хадгалах'}
          </button>
        </div>
      </section>
    </div>
  );
}

function AssetUpload({ label, url, onUploaded }: { label: string; url: string; onUploaded: (url: string) => void }) {
  return (
    <>
      <LosslessCloudinaryUpload label={label} formats={['png', 'jpg', 'jpeg']} preserveQuality onUploaded={(file) => onUploaded(file.url)} />
      {url && <a href={url} target="_blank" rel="noreferrer">Оруулсан {label.toLowerCase()}-г харах</a>}
    </>
  );
}
