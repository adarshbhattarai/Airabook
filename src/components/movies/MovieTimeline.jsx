import React from 'react';
import { ChevronDown, ChevronUp, Clapperboard, ImageIcon, RotateCcw, Shapes, Type, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import MovieStatusPill from '@/components/movies/MovieStatusPill';
import {
  formatCredits,
  formatDuration,
  isClip,
  itemDuration,
  itemKind,
  itemPages,
  itemStatus,
  styleLabel,
  movieErrorText,
} from '@/lib/movies';

const ICONS = { TITLE: Type, STILL: ImageIcon, MANIM_CLIP: Shapes, VEO_CLIP: Clapperboard };
const COLORS = {
  TITLE: 'bg-slate-600',
  STILL: 'bg-teal-700',
  MANIM_CLIP: 'bg-indigo-700',
  VEO_CLIP: 'bg-amber-700',
};

/** Every part of the video drawn to its length, so a clip that is too long stands out. */
const Strip = ({ items, selectedId, onSelect }) => (
  <div className="flex gap-1 overflow-x-auto p-1" aria-hidden="true">
    {items.map((item, index) => (
      <button key={item.itemId} type="button" tabIndex={-1} onClick={() => onSelect(item.itemId)}
        style={{ flexGrow: itemDuration(item), flexBasis: 0 }}
        className={[
          'h-12 min-w-[42px] overflow-hidden rounded-md px-1.5 text-left text-xs font-semibold',
          COLORS[item.kind] || 'bg-slate-600',
          item.status === 'PLANNED' ? 'opacity-50' : '',
          item.status === 'FAILED' ? 'ring-2 ring-rose-500' : '',
          item.itemId === selectedId ? 'ring-2 ring-app-iris ring-offset-1' : '',
        ].join(' ')}>
        <span className="block !text-white">{index + 1}</span>
        <span className="block truncate font-normal !text-white/80">{formatDuration(itemDuration(item))}</span>
      </button>
    ))}
  </div>
);

const Thumb = ({ item }) => {
  const Icon = ICONS[item.kind] || Clapperboard;
  return (
    <span aria-hidden="true"
      className={`flex h-11 w-[72px] shrink-0 items-center justify-center overflow-hidden rounded-lg text-white ${COLORS[item.kind] || 'bg-slate-600'}`}>
      {item.imageUrl
        ? <img src={item.imageUrl} alt="" loading="lazy" className="h-full w-full object-cover" />
        : <Icon className="h-4 w-4" />}
    </span>
  );
};

/** The parts of a video in playing order. `disabled` hides nothing but stops changes while one is being saved. */
export default function MovieTimeline({
  movie, styles, selectedId, editable, retryable, retryLabel, disabled, onSelect, onMove, onRemove, onRetry,
}) {
  const { items } = movie;
  return (
    <div data-testid="movie-timeline">
      <Strip items={items} selectedId={selectedId} onSelect={onSelect} />
      <ol className="mt-3 divide-y divide-app-gray-100 border-t border-app-gray-100">
        {items.map((item, index) => {
          const failed = item.status === 'FAILED';
          const reason = movieErrorText(item.errorCode, 'This part could not be made. Try it again or remove it.');
          const selected = item.itemId === selectedId;
          return (
            <li key={item.itemId} data-testid={`movie-item-${item.itemId}`}
              className={`flex flex-wrap items-center gap-x-3 gap-y-2 py-3 ${selected ? 'bg-app-iris/5' : ''}`}>
              <div className="flex min-w-0 flex-1 basis-72 items-center gap-3">
                {editable && (
                  <span className="flex flex-col">
                    <button type="button" aria-label={`Move ${item.title} up`} disabled={disabled || index === 0}
                      onClick={() => onMove(index, -1)}
                      className="rounded p-0.5 text-app-gray-600 hover:bg-app-gray-100 disabled:opacity-30">
                      <ChevronUp className="h-4 w-4" />
                    </button>
                    <button type="button" aria-label={`Move ${item.title} down`} disabled={disabled || index === items.length - 1}
                      onClick={() => onMove(index, 1)}
                      className="rounded p-0.5 text-app-gray-600 hover:bg-app-gray-100 disabled:opacity-30">
                      <ChevronDown className="h-4 w-4" />
                    </button>
                  </span>
                )}
                <button type="button" onClick={() => onSelect(item.itemId)} aria-pressed={selected}
                  className="flex min-w-0 flex-1 items-start gap-3 text-left">
                  <span className="w-5 shrink-0 text-right text-sm text-app-gray-600">{index + 1}</span>
                  <Thumb item={item} />
                  <span className="min-w-0">
                    <span className="line-clamp-2 text-sm font-semibold text-app-gray-900">{item.title}</span>
                    <span className="block text-xs text-app-gray-600">
                      {[itemKind(item.kind), styleLabel(item, styles), formatDuration(itemDuration(item)), itemPages(item)].filter(Boolean).join(' · ')}
                    </span>
                    {item.narration && (
                      <span className="mt-0.5 line-clamp-2 text-xs text-app-gray-600">“{item.narration}”</span>
                    )}
                  </span>
                </button>
              </div>
              <span className="ml-auto flex items-center gap-2.5">
                {isClip(item) && item.status === 'PLANNED' && (
                  <span className="whitespace-nowrap text-xs font-semibold text-app-gray-900">{formatCredits(item.credits)} cr</span>
                )}
                {isClip(item) && <MovieStatusPill status={itemStatus(item)} />}
                {failed && retryable && (
                  <Button variant="outline" size="sm" className="h-8 px-2.5 text-xs" disabled={disabled}
                    onClick={() => onRetry(item)} data-testid={`movie-item-retry-${item.itemId}`}>
                    <RotateCcw aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" />{retryLabel(item)}
                  </Button>
                )}
                {editable && (
                  <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Remove ${item.title}`}
                    disabled={disabled || items.length === 1} onClick={() => onRemove(item)}
                    data-testid={`movie-item-remove-${item.itemId}`}>
                    <X className="h-4 w-4" />
                  </Button>
                )}
              </span>
              {reason && (
                <p className="basis-full pl-8 text-xs text-rose-700" role="note">{reason}</p>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
