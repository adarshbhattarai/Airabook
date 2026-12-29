import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { formatCredits, isClip, itemKind, makesNewClip, PART_SECONDS, partChange, partForm } from '@/lib/movies';

const CLIP_KINDS = ['MANIM_CLIP', 'VEO_CLIP'];

const Field = ({ id, label, children }) => (
  <div>
    <Label htmlFor={id} className="text-small font-medium text-muted-foreground">{label}</Label>
    <div className="mt-1.5">{children}</div>
  </div>
);

/** Changes one part of a video. Only what the user touched is sent, and a new clip waits for approval. */
export default function ChangePartForm({ item, formats, disabled, onSave, onClose }) {
  const [form, setForm] = useState(() => partForm(item));
  const set = (change) => setForm((current) => ({ ...current, ...change }));
  const kinds = [...new Set([item.kind, ...CLIP_KINDS])]
    .filter((kind) => kind === item.kind || kind !== 'VEO_CLIP' || formats.veoAvailable);
  const range = PART_SECONDS[form.kind];
  const change = partChange(item, form);
  const newClip = makesNewClip(item, change);
  const price = form.kind === 'VEO_CLIP' ? formats.creditsPerVeoClip : formats.creditsPerManimClip;
  const seconds = Number(form.seconds);
  const problem = (!form.title.trim() && 'Give this part a title.')
    || (isClip(form) && !form.prompt.trim() && 'Describe what the clip should show.')
    || ('seconds' in change && !(Number.isInteger(seconds) && seconds >= range[0] && seconds <= range[1])
      && `Use a whole number from ${range[0]} to ${range[1]} seconds.`);

  return (
    <form className="mt-4 space-y-3 border-t border-border pt-4" data-testid="movie-part-form"
      onSubmit={(event) => {
        event.preventDefault();
        onSave(item, change);
      }}>
      <Field id="movie-part-title" label={form.kind === 'TITLE' ? 'Text on the card' : 'Title'}>
        <Input id="movie-part-title" value={form.title} maxLength={120} disabled={disabled}
          onChange={(event) => set({ title: event.target.value })} data-testid="movie-part-title" />
      </Field>
      {item.kind !== 'TITLE' && (
        <Field id="movie-part-kind" label="Kind">
          <NativeSelect id="movie-part-kind" className="w-full" value={form.kind} disabled={disabled}
            onChange={(event) => set({ kind: event.target.value })} data-testid="movie-part-kind">
            {kinds.map((kind) => <option key={kind} value={kind}>{itemKind(kind)}</option>)}
          </NativeSelect>
        </Field>
      )}
      {isClip(form) && (
        <>
          <Field id="movie-part-prompt" label="What it shows">
            <Textarea id="movie-part-prompt" value={form.prompt} maxLength={1000} disabled={disabled} className="min-h-[112px]"
              onChange={(event) => set({ prompt: event.target.value })} data-testid="movie-part-prompt" />
          </Field>
          <Field id="movie-part-style" label="Look">
            <NativeSelect id="movie-part-style" className="w-full" value={form.style} disabled={disabled}
              onChange={(event) => set({ style: event.target.value })} data-testid="movie-part-style">
              <option value="">From the description</option>
              {(formats.styles || []).map((style) => <option key={style.id} value={style.id}>{style.label}</option>)}
            </NativeSelect>
          </Field>
        </>
      )}
      <div className="grid grid-cols-2 gap-3">
        {range && (
          <Field id="movie-part-seconds" label="Length, in seconds">
            <Input id="movie-part-seconds" type="number" min={range[0]} max={range[1]} step="1" value={form.seconds} disabled={disabled}
              onChange={(event) => set({ seconds: event.target.value })} data-testid="movie-part-seconds" />
          </Field>
        )}
        <Field id="movie-part-transition" label="How it starts">
          <NativeSelect id="movie-part-transition" className="w-full" value={form.transition} disabled={disabled}
            onChange={(event) => set({ transition: event.target.value })} data-testid="movie-part-transition">
            {!item.transition && <option value="">Automatic</option>}
            <option value="CUT">Straight cut</option>
            <option value="DISSOLVE">Soft blend</option>
          </NativeSelect>
        </Field>
      </div>
      {problem && <p role="alert" className="text-small text-destructive [.theme-matrix_&]:!text-red-300">{problem}</p>}
      {newClip && !problem && (
        <p className="text-small text-muted-foreground" data-testid="movie-part-new-clip">
          This makes a new clip{price > 0 ? ` for about ${formatCredits(price)} credits` : ''}. You approve the price first, and you can go back to the one you have now.
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" variant="appPrimary" size="sm" disabled={disabled || !!problem || !Object.keys(change).length}
          data-testid="movie-part-save">
          Save changes
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={onClose}>Close</Button>
      </div>
    </form>
  );
}
