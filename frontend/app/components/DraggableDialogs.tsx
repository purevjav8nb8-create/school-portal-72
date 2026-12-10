'use client';

import { useEffect } from 'react';

interface Position {
  x: number;
  y: number;
}

interface ActiveDrag {
  dialog: HTMLElement;
  pointerId: number;
  pointerX: number;
  pointerY: number;
  position: Position;
  bounds: { left: number; right: number; top: number; bottom: number };
}

export default function DraggableDialogs() {
  useEffect(() => {
    const positions = new WeakMap<HTMLElement, Position>();
    let activeDrag: ActiveDrag | null = null;

    const onPointerDown = (event: PointerEvent) => {
      if (event.button !== 0 || !event.isPrimary || !(event.target instanceof Element)) return;

      const dialog = event.target.closest<HTMLElement>('[role="dialog"]');
      if (!dialog) return;

      const interactive = event.target.closest(
        'button, a, input, select, textarea, summary, [contenteditable="true"], [role="button"], [role="link"]',
      );
      if (interactive && dialog.contains(interactive)) return;

      const rect = dialog.getBoundingClientRect();
      const heading = event.target.closest('header, h1, h2, h3, [role="heading"]');
      const isHeading = heading?.closest('[role="dialog"]') === dialog
        && heading.getBoundingClientRect().top < rect.top + 112;
      if (!isHeading && event.clientY > rect.top + 44) return;

      const position = positions.get(dialog) ?? { x: 0, y: 0 };
      activeDrag = {
        dialog,
        pointerId: event.pointerId,
        pointerX: event.clientX,
        pointerY: event.clientY,
        position,
        bounds: {
          left: rect.left - position.x,
          right: rect.right - position.x,
          top: rect.top - position.y,
          bottom: rect.bottom - position.y,
        },
      };
      dialog.setPointerCapture(event.pointerId);
      event.preventDefault();
    };

    const onPointerMove = (event: PointerEvent) => {
      if (!activeDrag || activeDrag.pointerId !== event.pointerId) return;

      const { dialog, bounds, position, pointerX, pointerY } = activeDrag;
      const margin = 12;
      const minX = margin - bounds.left;
      const maxX = document.documentElement.clientWidth - margin - bounds.right;
      const minY = margin - bounds.top;
      const maxY = window.innerHeight - margin - bounds.bottom;
      const x = Math.min(Math.max(position.x + event.clientX - pointerX, minX), maxX);
      const y = Math.min(Math.max(position.y + event.clientY - pointerY, minY), maxY);

      positions.set(dialog, { x, y });
      dialog.style.setProperty('translate', `${x}px ${y}px`);
    };

    const stopDragging = (event: PointerEvent) => {
      if (activeDrag?.pointerId === event.pointerId) activeDrag = null;
    };

    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', stopDragging);
    window.addEventListener('pointercancel', stopDragging);

    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', stopDragging);
      window.removeEventListener('pointercancel', stopDragging);
    };
  }, []);

  return null;
}
