import React from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';

export default function MediaPreview({
  item,
  index,
  total,
  onClose,
  onPrevious,
  onNext,
}) {
  return (
    <div
      className="fixed inset-0 z-[100] bg-black/95 flex items-center justify-center p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <button
        className="absolute top-4 right-4 text-white/70 hover:text-white transition-colors"
        onClick={onClose}
      >
        <X className="h-8 w-8" />
      </button>

      <button
        className="absolute left-4 top-1/2 -translate-y-1/2 text-white/70 hover:text-white p-2 rounded-full hover:bg-white/10 transition-all"
        onClick={(e) => { e.stopPropagation(); onPrevious(); }}
      >
        <ChevronLeft className="h-8 w-8" />
      </button>

      <button
        className="absolute right-4 top-1/2 -translate-y-1/2 text-white/70 hover:text-white p-2 rounded-full hover:bg-white/10 transition-all"
        onClick={(e) => { e.stopPropagation(); onNext(); }}
      >
        <ChevronRight className="h-8 w-8" />
      </button>

      <div className="relative max-w-5xl w-full max-h-[85vh] flex flex-col items-center" onClick={e => e.stopPropagation()}>
        {item.type === 'video' ? (
          <video src={item.url} controls autoPlay className="max-w-full max-h-[80vh] rounded-lg shadow-2xl" />
        ) : (
          <img src={item.url} alt={item.name} className="max-w-full max-h-[80vh] object-contain rounded-lg shadow-2xl" />
        )}
        <div className="mt-4 text-white/80 text-sm font-medium">
          {index + 1} / {total}
        </div>
      </div>
    </div>
  );
}
