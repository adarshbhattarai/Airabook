import React, { useState } from 'react';
import { PencilLine, Undo2 } from 'lucide-react';
import ChangePartForm from '@/components/movies/ChangePartForm';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { canEditParts, isClip, itemKind, styleLabel } from '@/lib/movies';

const VEO_SECONDS = 8;
const MAX_LINE = 1_000;
const toSeconds = (ms) => (ms == null ? '' : String(ms / 1000));
const toMs = (seconds) => (seconds === '' ? null : Math.round(Number(seconds) * 1000));

const Preview = ({ item, portrait }) => {
  const shape = `w-full rounded-card bg-black object-contain ${portrait ? 'mx-auto max-h-[420px]' : 'aspect-video'}`;
  if (item.previewUrl) {
    return <video key={item.previewUrl} src={item.previewUrl} controls playsInline preload="metadata" className={shape} data-testid="movie-item-preview" />;
  }
  if (item.imageUrl) return <img src={item.imageUrl} alt={item.title} className={shape} />;
  return (
    <div className="flex aspect-video items-center justify-center rounded-card bg-[#14151c] px-6 text-center text-control !text-white">
      {item.kind === 'TITLE' ? item.title : 'The preview shows here when the clip is done.'}
    </div>
  );
};

/** The picture a part had before its last change, which the user can take back. */
const EarlierPicture = ({ item, portrait, disabled, onUndo }) => {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-4 border-t border-border pt-4" data-testid="movie-part-earlier">
      <p className="text-control text-foreground">
        {item.status === 'READY' ? 'The picture this part had before is kept.' : 'This part has a new picture that is not made yet. The one before is kept.'}
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        <Button variant="outline" size="sm" aria-expanded={open} onClick={() => setOpen((shown) => !shown)}>
          {open ? 'Hide earlier picture' : 'Show earlier picture'}
        </Button>
        <Button variant="outline" size="sm" disabled={disabled} onClick={() => onUndo(item)} data-testid="movie-part-undo">
          <Undo2 aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" />Use earlier picture
        </Button>
      </div>
      {open && <div className="mt-3"><Preview item={item.previous} portrait={portrait} /></div>}
    </div>
  );
};

/** One part of the video: its preview, the words spoken over it, where the clip starts and ends, and how to change it. */
export default function MovieItemPanel({ item, formats, portrait, editable, disabled, onSaveLine, onTrim, onChange, onUndo }) {
  const styles = formats?.styles;
  const [changing, setChanging] = useState(false);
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
      className="rounded-card border border-border bg-card p-4">
      <Preview item={item} portrait={portrait} />
      <h2 className="mt-3 text-control font-medium text-foreground">{item.title}</h2>
      <p className="text-small text-muted-foreground">{[itemKind(item.kind), styleLabel(item, styles)].filter(Boolean).join(' · ')}</p>
      {item.prompt && <p className="mt-2 text-small text-muted-foreground">{item.prompt}</p>}

      <div className="mt-4">
        <Label htmlFor="movie-item-line" className="text-small font-medium text-muted-foreground">Narration</Label>
        <Textarea id="movie-item-line" value={line} maxLength={MAX_LINE} disabled={!editable || disabled}
          onChange={(event) => setLine(event.target.value)} placeholder="Nothing is said here"
          className="mt-1.5 min-h-[96px] text-control" data-testid="movie-item-line" />
        {editable && line.trim() !== (item.narration || '') && (
          <Button variant="outline" size="sm" className="mt-2" disabled={disabled} onClick={() => onSaveLine(item, line.trim())}
            data-testid="movie-item-line-save">
            Save narration
          </Button>
        )}
      </div>

      {editable && isClip(item) && item.status === 'READY' && (
        <fieldset className="mt-4">
          <legend className="text-small font-medium text-muted-foreground">Trim, in seconds</legend>
          <div className="mt-1.5 flex items-center gap-2 text-control text-muted-foreground">
            <Input type="number" min="0" step="0.1" aria-label="Start" placeholder="Start" value={start} disabled={disabled}
              onChange={(event) => setStart(event.target.value)} className="w-24" data-testid="movie-item-trim-start" />
            to
            <Input type="number" min="0.5" step="0.1" aria-label="End" placeholder="End" value={end} disabled={disabled}
              onChange={(event) => setEnd(event.target.value)} className="w-24" data-testid="movie-item-trim-end" />
            <Button variant="outline" size="sm" className="h-9" disabled={disabled || !trimChanged || !trimValid}
              onClick={() => onTrim(item, startMs, endMs)} data-testid="movie-item-trim-save">
              Trim
            </Button>
          </div>
        </fieldset>
      )}

      {editable && item.previous && <EarlierPicture item={item} portrait={portrait} disabled={disabled} onUndo={onUndo} />}
      {editable && canEditParts(formats) && (changing ? (
        <ChangePartForm item={item} formats={formats} disabled={disabled} onSave={onChange} onClose={() => setChanging(false)} />
      ) : (
        <Button variant="outline" size="sm" className="mt-4" disabled={disabled} onClick={() => setChanging(true)} data-testid="movie-part-change">
          <PencilLine aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" />Change this part
        </Button>
      ))}
    </section>
  );
}
