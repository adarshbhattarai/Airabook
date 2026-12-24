import React, { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ChevronLeft, Film, Loader2, PencilLine, PlusCircle, Wand2 } from 'lucide-react';
import AddPageDialog from '@/components/movies/AddPageDialog';
import MovieItemPanel from '@/components/movies/MovieItemPanel';
import MoviePlayer from '@/components/movies/MoviePlayer';
import MovieQuoteCard from '@/components/movies/MovieQuoteCard';
import MovieStatusPill from '@/components/movies/MovieStatusPill';
import MovieTimeline from '@/components/movies/MovieTimeline';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/context/AuthContext';
import { useMovie, useMovieFormats } from '@/hooks/useMovies';
import { getCreditBalance } from '@/lib/billing';
import {
  formatCredits,
  formatDuration,
  isClip,
  isMovieEditable,
  isOutputOutdated,
  itemDuration,
  moveItem,
  movieErrorText,
  movieStatus,
  movieWarnings,
  raisedLimit,
  retryLimit,
  timelineItems,
} from '@/lib/movies';
import {
  approveMovie,
  cancelMovie,
  retryMovieItem,
  reviseMovie,
  stitchMovie,
  updateMovieLine,
  updateMovieTimeline,
  writeMovieNarration,
} from '@/services/moviesService';

const card = 'movies-card rounded-2xl border border-app-gray-100 bg-white p-5 shadow-appSoft';
const CANCELLABLE = ['PLANNING', 'AWAITING_APPROVAL', 'RENDERING', 'NEEDS_ATTENTION', 'STITCHING'];

const ProgressBar = ({ label, value }) => (
  <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value}
    className="mt-3 h-2 overflow-hidden rounded-full bg-app-gray-100">
    <div className={`h-full rounded-full bg-app-iris ${value == null ? 'w-1/3 animate-pulse' : ''}`}
      style={value == null ? undefined : { width: `${value}%` }} />
  </div>
);

const Working = ({ title, children, value }) => (
  <section role="status" className={card} data-testid="movie-progress">
    <p className="flex items-center gap-2 text-sm font-semibold text-app-gray-900">
      <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />{title}
    </p>
    <p className="mt-1 text-sm text-app-gray-600">{children}</p>
    <ProgressBar label={title} value={value} />
  </section>
);

const MovieView = ({ bookId, movie, setMovie, reload }) => {
  const { user, appUser, billing } = useAuth();
  const formats = useMovieFormats().data;
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [instruction, setInstruction] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [searchParams] = useSearchParams();
  const [editing, setEditing] = useState(searchParams.has('edit'));
  const [adding, setAdding] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [showLast, setShowLast] = useState(false);

  const ids = { bookId, movieId: movie.movieId };
  const { items, status } = movie;
  const own = movie.createdBy === user?.uid;
  const editable = own && isMovieEditable(movie);
  const bookTitle = appUser?.accessibleBookIds?.find((book) => book?.bookId === bookId)?.title || 'Book';
  const clips = items.filter(isClip);
  const readyClips = clips.filter((item) => item.status === 'READY').length;
  const selected = items.find((item) => item.itemId === selectedId) || items[0];
  const outdated = isOutputOutdated(movie);
  const finished = status === 'COMPLETED' && movie.output && !outdated;
  const showTimeline = items.length > 0 && !['PLANNING', 'PLAN_FAILED'].includes(status) && (!finished || editing);
  const stitchable = own && (status === 'CLIPS_READY' || (status === 'COMPLETED' && outdated));
  // Editing a finished video keeps its file until the next one is joined.
  const lastVersion = Boolean(movie.output) && !finished;
  const missingLines = items.some((item) => item.kind !== 'TITLE' && !item.narration);
  const planned = movie.sourceKind === 'BOOK' && !items.some((item) => item.clipJobId);

  /** Every button goes through here: one change at a time, and the server's answer replaces what is shown. */
  const run = async (name, action) => {
    if (busy) return false;
    setBusy(name);
    setError('');
    try {
      setMovie(await action());
      return true;
    } catch (failure) {
      setError(failure.message || 'That did not work. Try again.');
      if (failure.status === 409) reload();
      return false;
    } finally {
      setBusy('');
    }
  };
  const saveTimeline = (next) => run('timeline', () => updateMovieTimeline(ids, {
    timelineVersion: movie.timelineVersion,
    items: next,
  }));
  const addItem = async (entry) => {
    if (await saveTimeline([...timelineItems(items), entry])) setAdding(false);
  };
  const stitch = () => run('stitch', () => stitchMovie(ids, raisedLimit(movie, movie.stitchCredits)));
  const clipPrice = (item) => (item.kind === 'VEO_CLIP' ? formats?.creditsPerVeoClip : formats?.creditsPerManimClip) || 0;
  const retryLabel = (item) => {
    const price = clipPrice(item);
    const label = item.errorCode === 'MOVIE_BUDGET_REACHED' ? 'Raise limit and try again' : 'Try again';
    return price > 0 ? `${label} · ${formatCredits(price)} cr` : label;
  };

  return (
    <div className="mx-auto max-w-[1400px] space-y-5" data-testid="movie-page" data-movie-status={status}>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <Link to={`/movies?${new URLSearchParams({ bookId })}`} className="inline-flex items-center gap-1 text-xs font-medium text-app-gray-600 hover:text-app-iris">
            <ChevronLeft aria-hidden="true" size={14} />Videos from {bookTitle}
          </Link>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-semibold text-app-gray-900">{movie.title || bookTitle}</h1>
            <MovieStatusPill status={movieStatus(status)} data-testid="movie-status" />
          </div>
        </div>
        <div className="flex flex-wrap gap-2.5">
          {lastVersion && (
            <Button variant="outline" onClick={() => setShowLast((open) => !open)} data-testid="movie-show-last">
              {showLast ? 'Hide last video' : 'Show last video'}
            </Button>
          )}
          {finished && own && (
            <Button variant="outline" onClick={() => setEditing((open) => !open)} data-testid="movie-edit">
              <PencilLine aria-hidden="true" className="mr-2 h-4 w-4" />{editing ? 'Close timeline' : 'Edit timeline'}
            </Button>
          )}
          {own && CANCELLABLE.includes(status) && !cancelling && (
            <Button variant="outline" disabled={!!busy} onClick={() => setCancelling(true)} data-testid="movie-cancel">
              {status === 'STITCHING' ? 'Stop joining' : 'Cancel video'}
            </Button>
          )}
          {stitchable && (
            <Button variant="appPrimary" disabled={!!busy} onClick={stitch} data-testid="movie-stitch">
              {busy === 'stitch' ? <Loader2 aria-hidden="true" className="mr-2 h-4 w-4 animate-spin" /> : <Film aria-hidden="true" className="mr-2 h-4 w-4" />}
              {movie.output ? 'Join again' : 'Join video'}
              {movie.stitchCredits > 0 && ` · ${formatCredits(movie.stitchCredits)} credits`}
            </Button>
          )}
        </div>
      </header>

      {cancelling && CANCELLABLE.includes(status) && (
        <div role="alertdialog" aria-label="Cancel this video?" className={`${card} flex flex-wrap items-center justify-between gap-3`}>
          <p className="text-sm text-app-gray-900">
            {status === 'STITCHING'
              ? 'Stop joining? Your clips are kept. Narration already recorded is charged.'
              : 'Cancel this video? Clips already being made finish and are charged. They stay on their pages.'}
          </p>
          <div className="flex gap-2.5">
            <Button variant="outline" size="sm" onClick={() => setCancelling(false)}>Keep going</Button>
            <Button variant="destructive" size="sm" disabled={!!busy} data-testid="movie-cancel-confirm"
              onClick={async () => { if (await run('cancel', () => cancelMovie(ids))) setCancelling(false); }}>
              {status === 'STITCHING' ? 'Stop joining' : 'Cancel video'}
            </Button>
          </div>
        </div>
      )}

      {error && !adding && (
        <p role="alert" data-testid="movie-error" className="movies-feedback-error rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>
      )}
      {movie.errorCode && status !== 'PLAN_FAILED' && (
        <p role="alert" data-testid="movie-stopped" className="movies-feedback-error rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {movieErrorText(movie.errorCode)}
        </p>
      )}
      {status === 'AWAITING_APPROVAL' && movieWarnings(movie).map((warning) => (
        <p key={warning} className="movies-feedback-warning rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">{warning}</p>
      ))}
      {!own && (
        <p className="movies-feedback-warning rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Only the person who made this video can change it.
        </p>
      )}

      {status === 'PLANNING' && (
        <Working title="Planning your video">Airabook is reading the pages and picking the ones worth showing. You can leave this page.</Working>
      )}
      {status === 'RENDERING' && (
        <Working title={`${readyClips} of ${clips.length} clips done`} value={clips.length ? Math.round((readyClips / clips.length) * 100) : 0}>
          {formatCredits(movie.creditsUsed)} of up to {formatCredits(movie.maxCredits)} credits used. You can leave this page.
        </Working>
      )}
      {status === 'STITCHING' && (
        <Working title="Joining your video">Recording the narration and putting the parts together. This takes a few minutes, and longer when other videos are ahead of yours.</Working>
      )}

      {status === 'PLAN_FAILED' && (
        <section className={card} data-testid="movie-plan-failed">
          <h2 className="text-base font-semibold text-app-gray-900">We could not plan this video</h2>
          <p className="mt-1 text-sm text-app-gray-600">{movieErrorText(movie.errorCode || 'MOVIE_PLAN_FAILED')}</p>
          {own && (
            <Button variant="appPrimary" size="sm" className="mt-4" disabled={!!busy} onClick={() => run('revise', () => reviseMovie(ids))} data-testid="movie-plan-retry">
              Try again
            </Button>
          )}
        </section>
      )}

      {(finished || (lastVersion && showLast)) && <MoviePlayer movie={movie} outdated={outdated} />}

      {showTimeline && (
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
          <section aria-labelledby="movie-timeline-title" className={card}>
            <h2 id="movie-timeline-title" className="text-base font-semibold text-app-gray-900">
              {status === 'AWAITING_APPROVAL' && planned ? 'Plan' : 'Timeline'} · {items.length} {items.length === 1 ? 'part' : 'parts'} · about {formatDuration(items.reduce((sum, item) => sum + itemDuration(item), 0))}
            </h2>
            {editable && <p className="mb-3 text-sm text-app-gray-600">In story order. Move, remove or select a part to change it.</p>}
            <MovieTimeline movie={movie} styles={formats?.styles} selectedId={selected?.itemId} editable={editable} disabled={!!busy}
              retryable={own && ['NEEDS_ATTENTION', 'RENDERING'].includes(status)} retryLabel={retryLabel}
              onSelect={setSelectedId}
              onMove={(index, step) => saveTimeline(timelineItems(moveItem(items, index, step)))}
              onRemove={(item) => saveTimeline(timelineItems(items.filter((other) => other !== item)))}
              onRetry={(item) => run('retry', () => retryMovieItem(ids, item.itemId, retryLimit(movie, item, clipPrice(item))))} />

            {editable && (
              <div className="flex flex-wrap items-center gap-2.5 border-t border-app-gray-100 pt-4">
                <Button variant="outline" size="sm" disabled={!!busy} onClick={() => setAdding(true)} data-testid="movie-add-page">
                  <PlusCircle aria-hidden="true" className="mr-2 h-4 w-4" />Add a page
                </Button>
                {missingLines && (
                  <Button variant="outline" size="sm" disabled={!!busy} onClick={() => run('write', () => writeMovieNarration(ids))} data-testid="movie-write-narration">
                    {busy === 'write' ? <Loader2 aria-hidden="true" className="mr-2 h-4 w-4 animate-spin" /> : <Wand2 aria-hidden="true" className="mr-2 h-4 w-4" />}
                    Write missing narration
                  </Button>
                )}
              </div>
            )}

            {movie.skippedPages?.length > 0 && (
              <details className="mt-4 border-t border-app-gray-100 pt-4" data-testid="movie-skipped">
                <summary className="cursor-pointer text-sm font-semibold text-app-gray-900">Pages not used · {movie.skippedPages.length}</summary>
                <ul className="mt-2 max-h-72 space-y-2 overflow-y-auto">
                  {movie.skippedPages.map((page) => (
                    <li key={page.pageId} className="flex items-center justify-between gap-3 text-sm">
                      <span className="min-w-0">
                        <span className="block truncate text-app-gray-900">{page.title || 'Untitled page'}</span>
                        <span className="block text-xs text-app-gray-600">{page.reason}</span>
                      </span>
                      {editable && (
                        <Button variant="outline" size="sm" className="h-8 shrink-0 text-xs" disabled={!!busy} data-testid={`movie-include-${page.pageId}`}
                          onClick={() => addItem({ kind: 'MANIM_CLIP', chapterId: page.chapterId, pageId: page.pageId })}>
                          Use{formats?.creditsPerManimClip > 0 ? ` · ${formatCredits(formats.creditsPerManimClip)} cr` : ''}
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              </details>
            )}

            {editable && status === 'AWAITING_APPROVAL' && planned && (
              <form className="mt-4 flex flex-wrap items-center gap-2.5 border-t border-app-gray-100 pt-4"
                onSubmit={async (event) => {
                  event.preventDefault();
                  if (await run('revise', () => reviseMovie(ids, instruction.trim()))) setInstruction('');
                }}>
                <Input value={instruction} maxLength={1000} onChange={(event) => setInstruction(event.target.value)} aria-label="What should change"
                  placeholder="Tell the planner what to change, for example: make it shorter" className="movies-input h-10 min-w-0 flex-1 basis-64" data-testid="movie-revise-input" />
                <Button type="submit" variant="outline" size="sm" disabled={!!busy || !instruction.trim()} data-testid="movie-revise">Plan again</Button>
                <span className="text-xs text-app-gray-600">Free. It replaces this plan.</span>
              </form>
            )}
          </section>

          <div className="space-y-5">
            {movie.quote && status === 'AWAITING_APPROVAL' && (
              <MovieQuoteCard key={movie.quote.quoteId} movie={movie} balance={getCreditBalance(billing)} editable={editable}
                disabled={!!busy} approving={busy === 'approve'}
                onApprove={(maxCredits) => run('approve', () => approveMovie(ids, { quoteId: movie.quote.quoteId, maxCredits }))} />
            )}
            {selected && (
              <MovieItemPanel key={`${selected.itemId}-${movie.timelineVersion}`} item={selected} styles={formats?.styles} portrait={movie.aspects?.[0] === '9:16'}
                editable={editable} disabled={!!busy}
                onSaveLine={(item, text) => run('line', () => updateMovieLine(ids, item.itemId, text))}
                onTrim={(item, trimStartMs, trimEndMs) => saveTimeline(timelineItems(items.map((other) => (
                  other === item ? { ...item, trimStartMs, trimEndMs } : other
                ))))} />
            )}
            {movie.brief?.summary && (
              <section className={card}>
                <h2 className="text-sm font-semibold text-app-gray-900">How Airabook read your book</h2>
                <p className="mt-1 text-sm text-app-gray-600">{movie.brief.summary}</p>
              </section>
            )}
          </div>
        </div>
      )}

      <AddPageDialog open={adding} onOpenChange={setAdding} error={error} bookId={bookId} movie={movie} formats={formats}
        disabled={!!busy} onAdd={addItem} />
    </div>
  );
};

/** One movie or short: its plan and price, its clips while they are made, and the finished file. */
export default function MovieDetail() {
  const { bookId, movieId } = useParams();
  const { movie, loading, error, reload, setMovie } = useMovie(bookId, movieId);
  return (
    <div className="px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      {movie ? (
        <MovieView key={movie.movieId} bookId={bookId} movie={movie} setMovie={setMovie} reload={reload} />
      ) : (
        <div className={`${card} mx-auto max-w-xl text-center`} data-testid="movie-missing">
          {loading || !error ? (
            <p role="status" className="flex items-center justify-center gap-2 text-sm text-app-gray-600">
              <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />Loading video…
            </p>
          ) : (
            <>
              <h1 className="text-lg font-semibold text-app-gray-900">This video could not be opened</h1>
              <p className="mt-1 text-sm text-app-gray-600">{error.message}</p>
              <div className="mt-4 flex justify-center gap-2.5">
                <Button variant="outline" size="sm" onClick={() => reload()}>Try again</Button>
                <Button asChild variant="appPrimary" size="sm"><Link to={`/movies?${new URLSearchParams({ bookId })}`}>Back to videos</Link></Button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
