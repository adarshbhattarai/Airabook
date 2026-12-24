import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { isClip, itemKind, styleLabel } from '@/lib/movies';

const VEO_SECONDS = 8;
const MAX_LINE = 1_000;
const toSeconds = (ms) => (ms == null ? '' : String(ms / 1000));
const toMs = (seconds) => (seconds === '' ? null : Math.round(Number(seconds) * 1000));

const Preview = ({ item, portrait }) => {
  const shape = `w-full rounded-xl bg-black object-contain ${portrait ? 'mx-auto max-h-[420px]' : 'aspect-video'}`;
  if (item.previewUrl) {
    return <video key={item.previewUrl} src={item.previewUrl} controls playsInline preload="metadata" className={shape} data-testid="movie-item-preview" />;
  }
  if (item.imageUrl) return <img src={item.imageUrl} alt={item.title} className={shape} />;
  return (
    <div className="flex aspect-video items-center justify-center rounded-xl bg-[#242438] px-6 text-center text-sm !text-white">
      {item.kind === 'TITLE' ? item.title : 'The preview shows here when the clip is done.'}
    </div>
  );
};

/** One part of the video: its preview, the words spoken over it, and where the clip starts and ends. */
export default function MovieItemPanel({ item, styles, portrait, editable, disabled, onSaveLine, onTrim }) {
  const [line, setLine] = useState(item.narration || '');
  const [start, setStart] = useState(toSeconds(item.trimStartMs));
  const [end, setEnd] = useState(toSeconds(item.trimEndMs));
  const startMs = toMs(start);
  const endMs = toMs(end);
  const trimChanged = startMs !== (item.trimStartMs ?? null) || endMs !== (item.trimEndMs ?? null);
  const trimValid = (startMs ?? 0) >= 0
    && (endMs ?? item.durationMs) - (startMs ?? 0) >= 500
    && !(item.kind === 'VEO_CLIP' && endMs > VEO_SECONDS * 1000);

  return (
    <section aria-label={`Part: ${item.title}`} data-testid="movie-item-panel"
      className="movies-card rounded-2xl border border-app-gray-100 bg-white p-4 shadow-appSoft">
      <Preview item={item} portrait={portrait} />
      <h2 className="mt-3 text-sm font-semibold text-app-gray-900">{item.title}</h2>
      <p className="text-xs text-app-gray-600">{[itemKind(item.kind), styleLabel(item, styles)].filter(Boolean).join(' · ')}</p>
      {item.prompt && <p className="mt-2 text-xs text-app-gray-600">{item.prompt}</p>}

      <div className="mt-4">
        <Label htmlFor="movie-item-line" className="text-xs font-semibold text-app-gray-600">Narration</Label>
        <Textarea id="movie-item-line" value={line} maxLength={MAX_LINE} disabled={!editable || disabled}
          onChange={(event) => setLine(event.target.value)} placeholder="Nothing is said here"
          className="movies-input mt-1.5 min-h-[96px] text-sm" data-testid="movie-item-line" />
        {editable && line.trim() !== (item.narration || '') && (
          <Button variant="outline" size="sm" className="mt-2" disabled={disabled} onClick={() => onSaveLine(item, line.trim())}
            data-testid="movie-item-line-save">
            Save narration
          </Button>
        )}
      </div>

      {editable && isClip(item) && item.status === 'READY' && (
        <fieldset className="mt-4">
          <legend className="text-xs font-semibold text-app-gray-600">Trim, in seconds</legend>
          <div className="mt-1.5 flex items-center gap-2 text-sm text-app-gray-600">
            <Input type="number" min="0" step="0.1" aria-label="Start" placeholder="Start" value={start} disabled={disabled}
              onChange={(event) => setStart(event.target.value)} className="movies-input h-9 w-24" data-testid="movie-item-trim-start" />
            to
            <Input type="number" min="0.5" step="0.1" aria-label="End" placeholder="End" value={end} disabled={disabled}
              onChange={(event) => setEnd(event.target.value)} className="movies-input h-9 w-24" data-testid="movie-item-trim-end" />
            <Button variant="outline" size="sm" className="h-9" disabled={disabled || !trimChanged || !trimValid}
              onClick={() => onTrim(item, startMs, endMs)} data-testid="movie-item-trim-save">
              Trim
            </Button>
          </div>
        </fieldset>
      )}
    </section>
  );
}
