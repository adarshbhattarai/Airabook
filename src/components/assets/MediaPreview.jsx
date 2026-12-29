import React, { useEffect, useRef } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { cn } from '@/lib/utils';

const controlClass = 'absolute flex h-10 w-10 items-center justify-center rounded-full bg-black/50 text-white transition-colors hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white';

/** Full-screen view of an album's photos and videos, with arrow keys and Escape. `openKey` names the item shown. */
const MediaPreview = ({ media, openKey, onChange, onClose }) => {
  const openerRef = useRef(document.activeElement);
  const index = media.findIndex((entry) => entry.key === openKey);
  const item = media[index];

  const goPrev = () => onChange(media[(index - 1 + media.length) % media.length].key);
  const goNext = () => onChange(media[(index + 1) % media.length].key);

  useEffect(() => {
    if (!item) return undefined;
    const onKey = (e) => {
      if (e.key === 'ArrowLeft') goPrev();
      if (e.key === 'ArrowRight') goNext();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!item) return null;

  return (
    <DialogPrimitive.Root open onOpenChange={(open) => !open && onClose()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Content
          aria-describedby={undefined}
          onClick={onClose}
          onCloseAutoFocus={(e) => { e.preventDefault(); openerRef.current?.focus?.(); }}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/95 p-4 outline-none"
        >
          <DialogPrimitive.Title className="sr-only">Media preview</DialogPrimitive.Title>
          <div className="relative flex max-h-[85vh] w-full max-w-5xl flex-col items-center" onClick={(e) => e.stopPropagation()}>
            {item.type === 'video' ? (
              <video src={item.url} controls autoPlay className="max-h-[80vh] max-w-full rounded-lg" />
            ) : (
              <img src={item.url} alt="" className="max-h-[80vh] max-w-full rounded-lg object-contain" />
            )}
            <div role="status" className="mt-4 text-small font-medium" style={{ color: 'rgba(255, 255, 255, 0.85)' }}>{index + 1} / {media.length}</div>
          </div>
          <button type="button" aria-label="Previous" className={cn(controlClass, 'left-3 top-1/2 -translate-y-1/2')} onClick={(e) => { e.stopPropagation(); goPrev(); }}>
            <ChevronLeft aria-hidden="true" className="h-6 w-6" />
          </button>
          <button type="button" aria-label="Next" className={cn(controlClass, 'right-3 top-1/2 -translate-y-1/2')} onClick={(e) => { e.stopPropagation(); goNext(); }}>
            <ChevronRight aria-hidden="true" className="h-6 w-6" />
          </button>
          <button type="button" aria-label="Close preview" className={cn(controlClass, 'right-3 top-3')} onClick={(e) => { e.stopPropagation(); onClose(); }}>
            <X aria-hidden="true" className="h-6 w-6" />
          </button>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
};

export default MediaPreview;
