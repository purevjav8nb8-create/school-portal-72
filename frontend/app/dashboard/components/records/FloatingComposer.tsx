'use client';

import { cloneElement, ReactElement, ReactNode, useState } from 'react';
import { Plus, X } from 'lucide-react';

interface Props {
  title: string;
  label: string;
  trigger?: ReactElement<{ onClick?: () => void }>;
  headerAction?: ReactNode;
  onOpen?: () => void;
  children: (close: () => void) => ReactNode;
}

export default function FloatingComposer({ title, label, trigger, headerAction, onOpen, children }: Props) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const openComposer = () => {
    onOpen?.();
    setOpen(true);
  };

  return (
    <>
      {trigger ? cloneElement(trigger, { onClick: openComposer }) : (
        <button
          type="button"
          aria-label={label}
          title={label}
          onClick={openComposer}
          className="xstyle-0083022612"
        >
          <Plus size={24} />
        </button>
      )}
      {open && (
        <div
          role="presentation"
          onMouseDown={(event) => { if (event.target === event.currentTarget) close(); }}
          className="xstyle-b92cf0563c"
        >
          <section role="dialog" aria-modal="true" aria-label={title} className="xstyle-d7901982d1">
            <header className="xstyle-24a5c8a6d4">
              <h2 className="xstyle-41cfbc47db">{title}</h2>
              <div className="xstyle-dc55c765f2">
                {headerAction}
                <button type="button" aria-label="Цонх хаах" title="Цонх хаах" onClick={close} className="xstyle-3dc29464eb">
                  <X size={19} />
                </button>
              </div>
            </header>
            <div className="xstyle-9573c37de6">
              {children(close)}
            </div>
          </section>
        </div>
      )}
    </>
  );
}
