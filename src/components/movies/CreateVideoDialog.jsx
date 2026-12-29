import React, { useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, Loader2, Minus, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  dialogCardClass,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import {
  createMovieRequest,
  defaultMovieOptions,
  estimateCredits,
  formatCredits,
  withMargin,
} from '@/lib/movies';
import { choiceClass } from '@/lib/movieClips';
import { listBookChapters } from '@/services/bookPagesService';
import { createMovie } from '@/services/moviesService';

const FORMAT_HINTS = {
  AUTO: 'Airabook picks. Recommended',
  EXPLAINER: 'Diagrams and a clear voice',
  DOCUMENTARY: 'Cinematic scenes, calm narrator',
};
const ASPECTS = { '16:9': 'Landscape 16:9', '9:16': 'Portrait 9:16' };
const LENGTHS = { MOVIE: [300, 360, 480, 600], SHORT: [30, 45, 60] };

const lengthLabel = (seconds) => (seconds < 120 ? `${seconds} seconds` : `${seconds / 60} minutes`);
const outputHint = (output) => (output.maxSeconds <= 120
  ? `${output.minSeconds} to ${output.maxSeconds} seconds, portrait`
  : `${output.minSeconds / 60} to ${output.maxSeconds / 60} minutes`);

const Choice = ({ selected, title, hint, onSelect, testId, children }) => (
  <button
    type="button"
    role="radio"
    aria-checked={selected}
    onClick={onSelect}
    data-testid={testId}
    className={choiceClass(selected)}
  >
    <span className="flex items-center gap-2.5 text-control font-medium text-foreground">
      {children}
      {title}
    </span>
    {hint && <span className="mt-0.5 block text-small text-muted-foreground">{hint}</span>}
  </button>
);

const ChoiceRow = ({ label, columns, children }) => (
  <div role="radiogroup" aria-label={label}>
    <p className="mb-2 text-small font-medium text-muted-foreground">{label}</p>
    <div className={`grid gap-2.5 ${columns === 3 ? 'sm:grid-cols-3' : 'grid-cols-2'}`}>{children}</div>
  </div>
);

const Counter = ({ label, value, max, onChange, disabled, testId }) => (
  <div className="flex shrink-0 items-center gap-2">
    <Button type="button" variant="outline" size="icon" className="h-9 w-9" aria-label={`Fewer ${label}`}
      disabled={disabled || value <= 0} onClick={() => onChange(value - 1)}>
      <Minus className="h-4 w-4" />
    </Button>
    <output aria-label={label} className="w-6 text-center text-control font-medium text-foreground" data-testid={testId}>{value}</output>
    <Button type="button" variant="outline" size="icon" className="h-9 w-9" aria-label={`More ${label}`}
      disabled={disabled || value >= max} onClick={() => onChange(value + 1)}>
      <Plus className="h-4 w-4" />
    </Button>
    <span className="w-12 text-small text-muted-foreground">max {max}</span>
  </div>
);

const Check = ({ checked, onChange, title, hint, testId, disabled }) => (
  <label className="flex items-start gap-2.5 text-control text-foreground">
    <input type="checkbox" className="mt-0.5 h-4 w-4 accent-primary" checked={checked} disabled={disabled}
      onChange={(event) => onChange(event.target.checked)} data-testid={testId} />
    <span>
      {title}
      <span className="block text-small text-muted-foreground">{hint}</span>
    </span>
  </label>
);

const initialOptions = (formats, instruction, outputId) => ({
  ...defaultMovieOptions(formats, outputId),
  format: 'AUTO',
  narration: true,
  captions: true,
  clipSound: false,
  chapterIds: [],
  autoRun: false,
  maxCredits: null,
  instruction: instruction || '',
});

/** The choices for a new video. Without a `bookId` it is made from the user's idea, which is then required. */
export const CreateVideoForm = ({ bookId, instruction, formats, onCancel, onCreated }) => {
  // An idea starts as a short, which costs far less to try than a movie of several minutes.
  const [options, setOptions] = useState(() => initialOptions(formats, instruction, bookId ? 'MOVIE' : 'SHORT'));
  const [advanced, setAdvanced] = useState(false);
  const [wholeBook, setWholeBook] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const attempt = useRef({ body: '', key: '' });
  const chapters = useQuery({
    queryKey: ['book-chapter-titles', bookId],
    queryFn: () => listBookChapters(bookId),
    enabled: !wholeBook,
  });

  const output = formats.outputTypes.find((type) => type.id === options.outputType);
  const estimate = estimateCredits(formats, options);
  const limit = options.maxCredits ?? withMargin(estimate);
  const set = (change) => {
    setError('');
    setOptions((current) => ({ ...current, ...change }));
  };
  const toggleChapter = (id, checked) => set({
    chapterIds: checked ? [...options.chapterIds, id] : options.chapterIds.filter((other) => other !== id),
  });
  const incomplete = bookId ? !wholeBook && !options.chapterIds.length : !options.instruction.trim();

  const submit = async (event) => {
    event.preventDefault();
    const request = createMovieRequest(bookId, { ...options, maxCredits: limit });
    // The same request keeps its key, so pressing the button again after a lost answer makes no second video.
    const body = JSON.stringify(request);
    if (attempt.current.body !== body) attempt.current = { body, key: crypto.randomUUID() };
    setSubmitting(true);
    setError('');
    try {
      onCreated(await createMovie(request, attempt.current.key));
    } catch (failure) {
      setError(failure.message || 'The video could not be started. Try again.');
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={submit} className="mt-5 space-y-5">
      {!bookId && (
        <div>
          <Label htmlFor="create-video-idea" className="text-small font-medium text-muted-foreground">What is it about?</Label>
          <Textarea id="create-video-idea" value={options.instruction} maxLength={1000} required
            onChange={(event) => set({ instruction: event.target.value })}
            placeholder="For example: how a volcano forms, told by a curious fox" className="mt-2 min-h-[112px]" data-testid="create-video-idea" />
        </div>
      )}
      <ChoiceRow label="What do you want">
        {formats.outputTypes.map((type) => (
          <Choice key={type.id} title={type.label} hint={outputHint(type)} selected={type.id === output.id}
            onSelect={() => set(defaultMovieOptions(formats, type.id))} testId={`create-video-type-${type.id}`} />
        ))}
      </ChoiceRow>

      <ChoiceRow label="Style" columns={3}>
        {formats.formats.map((format) => (
          <Choice key={format.id} title={format.label} hint={FORMAT_HINTS[format.id]}
            selected={format.id === options.format} onSelect={() => set({ format: format.id })}
            testId={`create-video-format-${format.id}`} />
        ))}
      </ChoiceRow>

      {output.aspects.length > 1 && (
        <ChoiceRow label="Shape">
          {output.aspects.map((aspect) => (
            <Choice key={aspect} title={ASPECTS[aspect] || aspect} selected={aspect === options.aspect}
              onSelect={() => set({ aspect })} testId={`create-video-aspect-${aspect}`}>
              <span aria-hidden="true" className={`rounded-sm border-2 border-current ${aspect === '9:16' ? 'h-6 w-3.5' : 'h-4 w-7'}`} />
            </Choice>
          ))}
        </ChoiceRow>
      )}

      {bookId && (
        <div>
          <Label htmlFor="create-video-instruction" className="text-small font-medium text-muted-foreground">
            Anything to focus on? (optional)
          </Label>
          <Textarea id="create-video-instruction" value={options.instruction} maxLength={1000}
            onChange={(event) => set({ instruction: event.target.value })}
            placeholder="For example: keep it simple, and spend more time on chapter 2"
            className="mt-2 min-h-[64px]" data-testid="create-video-instruction" />
        </div>
      )}

      <div className="rounded-card border border-border bg-muted">
        <button type="button" aria-expanded={advanced} onClick={() => setAdvanced((open) => !open)}
          data-testid="create-video-advanced"
          className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-control text-muted-foreground">
          <span>
            <span className="font-semibold text-foreground">Advanced</span>
            {' · '}{lengthLabel(options.targetSeconds)}
            {' · '}up to {options.veoClips} cinematic and {options.manimClips} animated clips
            {' · '}{options.autoRun ? 'runs to the end' : 'plan first'}
          </span>
          <ChevronDown aria-hidden="true" className={`h-4 w-4 shrink-0 transition-transform ${advanced ? 'rotate-180' : ''}`} />
        </button>

        {advanced && (
          <div className="space-y-5 border-t border-border px-4 py-4">
            <div className="flex items-center justify-between gap-4">
              <Label htmlFor="create-video-length" className="text-control font-medium text-foreground">Length</Label>
              <NativeSelect id="create-video-length" className="w-44" value={options.targetSeconds}
                onChange={(event) => set({ targetSeconds: Number(event.target.value) })} data-testid="create-video-length">
                {(LENGTHS[output.id] || [output.defaultSeconds])
                  .filter((seconds) => seconds >= output.minSeconds && seconds <= output.maxSeconds)
                  .map((seconds) => <option key={seconds} value={seconds}>{lengthLabel(seconds)}</option>)}
              </NativeSelect>
            </div>

            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1 basis-52">
                  <p className="text-control font-medium text-foreground">Cinematic clips <span className="font-normal text-muted-foreground">(Veo)</span></p>
                  <p className="text-small text-muted-foreground">
                    {formats.veoAvailable
                      ? `8 second live-action style clips · ${formats.creditsPerVeoClip > 0 ? `${formatCredits(formats.creditsPerVeoClip)} credits each` : 'included for your account'}`
                      : 'Not enabled for your account. The plan uses animated clips and images.'}
                  </p>
                </div>
                <Counter label="cinematic clips" value={options.veoClips} max={formats.veoAvailable ? output.veoClips.max : 0}
                  onChange={(veoClips) => set({ veoClips })} testId="create-video-veo-count" />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1 basis-52">
                  <p className="text-control font-medium text-foreground">Animated clips <span className="font-normal text-muted-foreground">(Manim)</span></p>
                  <p className="text-small text-muted-foreground">
                    Diagrams and animation · about {formatCredits(formats.creditsPerManimClip)} credits each
                  </p>
                </div>
                <Counter label="animated clips" value={options.manimClips} max={output.manimClips.max}
                  onChange={(manimClips) => set({ manimClips })} testId="create-video-manim-count" />
              </div>
              <p className="text-small text-muted-foreground">The plan uses at most these numbers. The rest is images and title cards.</p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <Check title="AI narration" hint={`A voice reads a script made from your ${bookId ? 'book' : 'idea'}`} checked={options.narration}
                onChange={(narration) => set({ narration })} testId="create-video-narration" />
              <Check title="Captions" hint="Shown in the video, plus a .vtt file" checked={options.captions}
                onChange={(captions) => set({ captions })} testId="create-video-captions" />
              <Check title="Sound in cinematic clips" hint="Keep the sound Veo makes" checked={options.clipSound}
                disabled={!options.veoClips} onChange={(clipSound) => set({ clipSound })} testId="create-video-clip-sound" />
              {bookId && (
                <Check title="Whole book" hint="Airabook picks the pages worth showing" checked={wholeBook}
                  onChange={(checked) => {
                    setWholeBook(checked);
                    set({ chapterIds: [] });
                  }} testId="create-video-whole-book" />
              )}
            </div>

            {!wholeBook && (
              <fieldset data-testid="create-video-chapters">
                <legend className="text-small font-medium text-muted-foreground">Chapters to use</legend>
                {chapters.isLoading && <p role="status" className="mt-2 text-control text-muted-foreground">Loading chapters…</p>}
                {chapters.isError && <p role="alert" className="mt-2 text-control text-destructive [.theme-matrix_&]:!text-red-300">The chapters could not be loaded.</p>}
                <div className="mt-2 max-h-40 space-y-2 overflow-y-auto">
                  {chapters.data?.map((chapter) => (
                    <label key={chapter.id} className="flex items-center gap-2.5 text-control text-foreground">
                      <input type="checkbox" className="h-4 w-4 accent-primary"
                        checked={options.chapterIds.includes(chapter.id)}
                        onChange={(event) => toggleChapter(chapter.id, event.target.checked)} />
                      {chapter.title}
                    </label>
                  ))}
                </div>
              </fieldset>
            )}

            <fieldset className="space-y-2.5">
              <legend className="mb-2 text-small font-medium text-muted-foreground">When to spend credits</legend>
              <label className="flex items-center gap-2.5 text-control text-foreground">
                <input type="radio" name="create-video-review" className="h-4 w-4 accent-primary" checked={!options.autoRun}
                  onChange={() => set({ autoRun: false })} />
                Show me the plan and price first
              </label>
              <div className="flex flex-wrap items-center gap-2.5 text-control text-foreground">
                <label className="flex items-center gap-2.5">
                  <input type="radio" name="create-video-review" className="h-4 w-4 accent-primary" checked={options.autoRun}
                    onChange={() => set({ autoRun: true })} data-testid="create-video-auto" />
                  Run to the end, up to
                </label>
                <Input type="number" min="0" step="1" aria-label="Credit limit" className="w-28"
                  value={limit} disabled={!options.autoRun} data-testid="create-video-limit"
                  onChange={(event) => set({ maxCredits: Math.max(0, Math.floor(Number(event.target.value) || 0)) })} />
                credits
              </div>
            </fieldset>
          </div>
        )}
      </div>

      {error && (
        <p role="alert" data-testid="create-video-error"
          className="rounded-control border border-destructive/30 bg-destructive/10 px-3 py-2 text-control text-destructive [.theme-matrix_&]:!text-red-300">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border pt-4">
        <div>
          <p className="text-small text-muted-foreground">Estimate. The plan shows the exact price</p>
          <p className="text-section text-foreground" data-testid="create-video-estimate">
            About {formatCredits(estimate)} credits
          </p>
        </div>
        <div className="flex gap-2.5">
          <Button variant="outline" onClick={onCancel} type="button" data-testid="create-video-cancel">Cancel</Button>
          <Button variant="appPrimary" type="submit" disabled={submitting || incomplete} data-testid="create-video-submit">
            {submitting && <Loader2 aria-hidden="true" className="mr-2 h-4 w-4 animate-spin" />}
            {options.autoRun ? 'Create video' : 'Create plan'}
          </Button>
        </div>
      </div>
    </form>
  );
};

/** Starts a movie or a short from a book. `formats` comes from the server, which decides limits and prices. */
export default function CreateVideoDialog({ open, onOpenChange, bookId, bookTitle, instruction, formats, onCreated }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-testid="create-video-dialog"
        className={`${dialogCardClass} max-w-xl`}>
        <DialogHeader className="!text-left">
          <DialogTitle className="text-section">Create a video from {bookTitle || 'this book'}</DialogTitle>
          <DialogDescription className="text-control text-muted-foreground">
            Airabook reads the book, picks the pages worth showing and drafts a plan. Planning is free.
          </DialogDescription>
        </DialogHeader>
        {open && (
          <CreateVideoForm bookId={bookId} instruction={instruction} formats={formats}
            onCancel={() => onOpenChange(false)} onCreated={onCreated} />
        )}
      </DialogContent>
    </Dialog>
  );
}
