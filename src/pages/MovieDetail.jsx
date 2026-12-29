import React, { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Film, Loader2, PencilLine, Plus, Wand2 } from 'lucide-react';
import { ErrorState, LoadingState } from '@/components/app/PageStates';
import { PageContent } from '@/components/app/PageTitle';
import AddPageDialog from '@/components/movies/AddPageDialog';
import MovieCancelPrompt from '@/components/movies/MovieCancelPrompt';
import MovieItemPanel from '@/components/movies/MovieItemPanel';
import MovieNotice from '@/components/movies/MovieNotice';
import MoviePlayer from '@/components/movies/MoviePlayer';
import MovieProgress from '@/components/movies/MovieProgress';
import MovieQuoteCard from '@/components/movies/MovieQuoteCard';
import MovieSkippedPages from '@/components/movies/MovieSkippedPages';
import MovieSoundPanel from '@/components/movies/MovieSoundPanel';
import MovieStatusPill from '@/components/movies/MovieStatusPill';
import MovieTimeline from '@/components/movies/MovieTimeline';
import MovieVersions from '@/components/movies/MovieVersions';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/context/AuthContext';
import { useMovie, useMovieFormats } from '@/hooks/useMovies';
import { getCreditBalance } from '@/lib/billing';
import {
  canEditParts,
  formatCredits,
  formatDuration,
  isClip,
  isIdeaMovie,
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
  addMovieItem,
  approveMovie,
  cancelMovie,
  changeMovieAudio,
  changeMovieItem,
  deleteMovieVersion,
  restoreMovieVersion,
  retryMovieItem,
  reviseMovie,
  stitchMovie,
  undoMovieItem,
  updateMovieLine,
  updateMovieTimeline,
  writeMovieNarration,
} from '@/services/moviesService';

const card = 'rounded-card border border-border bg-card p-4';
const CANCELLABLE = ['PLANNING', 'AWAITING_APPROVAL', 'RENDERING', 'NEEDS_ATTENTION', 'STITCHING'];

const MovieView = ({ bookId, movie, setMovie, reload }) => {
  const { user, appUser, billing } = useAuth();
  const formats = useMovieFormats().data;
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [instruction, setInstruction] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [searchParams] = useSearchParams();
  const [editing, setEditing] = useState(searchParams.has('edit'));
  // Null when closed. `afterItemId` is where the new part goes, or undefined for the end.
  const [adding, setAdding] = useState(null);
  const [cancelling, setCancelling] = useState(false);
  const [showLast, setShowLast] = useState(false);

  const ids = { bookId, movieId: movie.movieId };
  const { items, status } = movie;
  const fromIdea = isIdeaMovie(movie);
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
  const editsParts = editable && canEditParts(formats);
  // A video that was finished once is edited part by part, so its plan is not written again.
  const planned = movie.sourceKind !== 'CLIPS' && !movie.output && !items.some((item) => item.clipJobId);

  /** Every button goes through here: one change at a time, and the server's answer replaces what is shown and is returned. */
  const run = async (name, action) => {
    if (busy) return false;
    setBusy(name);
    setError('');
    try {
      const changed = await action();
      setMovie(changed);
      return changed;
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
    if (await saveTimeline([...timelineItems(items), entry])) setAdding(null);
  };
  const addPart = async (part, afterItemId) => {
    const changed = await run('add', () => addMovieItem(ids, {
      timelineVersion: movie.timelineVersion, ...part, ...(afterItemId ? { afterItemId } : {}),
    }));
    if (!changed) return;
    setAdding(null);
    setSelectedId(changed.items.find((item) => !items.some((known) => known.itemId === item.itemId))?.itemId || selectedId);
  };
  const stitch = () => run('stitch', () => stitchMovie(ids, raisedLimit(movie, movie.stitchCredits)));
  const clipPrice = (item) => (item.kind === 'VEO_CLIP' ? formats?.creditsPerVeoClip : formats?.creditsPerManimClip) || 0;
  const retryLabel = (item) => {
    const price = clipPrice(item);
    const label = item.errorCode === 'MOVIE_BUDGET_REACHED' ? 'Raise limit and try again' : 'Try again';
    return price > 0 ? `${label} · ${formatCredits(price)} cr` : label;
  };

  return (
    <div className="space-y-5" data-testid="movie-page" data-movie-status={status}>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <Button asChild variant="ghost" size="sm" className="-ml-2.5 mb-3 gap-1.5 text-muted-foreground">
            <Link to={fromIdea ? '/movies' : `/movies?${new URLSearchParams({ bookId })}`}><ArrowLeft aria-hidden="true" className="h-4 w-4" />{fromIdea ? 'Movie library' : `Videos from ${bookTitle}`}</Link>
          </Button>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <h1 className="break-words text-title text-foreground">{movie.title || (fromIdea ? 'New video' : bookTitle)}</h1>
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
        <MovieCancelPrompt joining={status === 'STITCHING'} disabled={!!busy} onKeep={() => setCancelling(false)}
          onConfirm={async () => { if (await run('cancel', () => cancelMovie(ids))) setCancelling(false); }} />
      )}

      {error && !adding && (
        <MovieNotice role="alert" data-testid="movie-error">{error}</MovieNotice>
      )}
      {movie.errorCode && status !== 'PLAN_FAILED' && (
        <MovieNotice role="alert" data-testid="movie-stopped">
          {movieErrorText(movie.errorCode)}
        </MovieNotice>
      )}
      {status === 'AWAITING_APPROVAL' && movieWarnings(movie).map((warning) => (
        <MovieNotice key={warning} tone="warning">{warning}</MovieNotice>
      ))}
      {!own && (
        <MovieNotice tone="warning">
          Only the person who made this video can change it.
        </MovieNotice>
      )}

      {status === 'PLANNING' && (
        <MovieProgress title="Planning your video">{fromIdea ? 'Airabook is writing the script and choosing the scenes.' : 'Airabook is reading the pages and picking the ones worth showing.'} You can leave this page.</MovieProgress>
      )}
      {status === 'RENDERING' && (
        <MovieProgress title={`${readyClips} of ${clips.length} clips done`} value={clips.length ? Math.round((readyClips / clips.length) * 100) : 0}>
          {formatCredits(movie.creditsUsed)} of up to {formatCredits(movie.maxCredits)} credits used. You can leave this page.
        </MovieProgress>
      )}
      {status === 'STITCHING' && (
        <MovieProgress title="Joining your video">Recording the narration and putting the parts together. This takes a few minutes, and longer when other videos are ahead of yours.</MovieProgress>
      )}

      {status === 'PLAN_FAILED' && (
        <section className={card} data-testid="movie-plan-failed">
          <h2 className="text-section text-foreground">We could not plan this video</h2>
          <p className="mt-1 text-control text-muted-foreground">{movieErrorText(movie.errorCode || 'MOVIE_PLAN_FAILED')}</p>
          {own && (
            <Button variant="appPrimary" size="sm" className="mt-4" disabled={!!busy} onClick={() => run('revise', () => reviseMovie(ids))} data-testid="movie-plan-retry">
              Try again
            </Button>
          )}
        </section>
      )}

      {(finished || (lastVersion && showLast)) && <MoviePlayer movie={movie} outdated={outdated} />}

      {showTimeline && (
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
          <section aria-labelledby="movie-timeline-title" className={card}>
            <h2 id="movie-timeline-title" className="text-section text-foreground">
              {status === 'AWAITING_APPROVAL' && planned ? 'Plan' : 'Timeline'} · {items.length} {items.length === 1 ? 'part' : 'parts'} · about {formatDuration(items.reduce((sum, item) => sum + itemDuration(item), 0))}
            </h2>
            {editable && <p className="mb-3 text-control text-muted-foreground">In story order. Move, remove or select a part to change it.</p>}
            <MovieTimeline movie={movie} styles={formats?.styles} selectedId={selected?.itemId}
              onInsert={editsParts ? (item) => setAdding({ afterItemId: item.itemId }) : undefined} editable={editable} disabled={!!busy}
              retryable={own && ['NEEDS_ATTENTION', 'RENDERING'].includes(status)} retryLabel={retryLabel}
              onSelect={setSelectedId}
              onMove={(index, step) => saveTimeline(timelineItems(moveItem(items, index, step)))}
              onRemove={(item) => saveTimeline(timelineItems(items.filter((other) => other !== item)))}
              onRetry={(item) => run('retry', () => retryMovieItem(ids, item.itemId, retryLimit(movie, item, clipPrice(item))))} />

            {editable && (
              <div className="flex flex-wrap items-center gap-2.5 border-t border-border pt-4">
                <Button variant="outline" size="sm" disabled={!!busy} onClick={() => setAdding({})} data-testid="movie-add-page">
                  <Plus aria-hidden="true" className="mr-2 h-4 w-4" />{editsParts ? 'Add a part' : 'Add a page'}
                </Button>
                {missingLines && (
                  <Button variant="outline" size="sm" disabled={!!busy} onClick={() => run('write', () => writeMovieNarration(ids))} data-testid="movie-write-narration">
                    {busy === 'write' ? <Loader2 aria-hidden="true" className="mr-2 h-4 w-4 animate-spin" /> : <Wand2 aria-hidden="true" className="mr-2 h-4 w-4" />}
                    Write missing narration
                  </Button>
                )}
              </div>
            )}

            <MovieSkippedPages pages={movie.skippedPages} editable={editable} disabled={!!busy} credits={formats?.creditsPerManimClip} onAdd={addItem} />

            {editable && status === 'AWAITING_APPROVAL' && planned && (
              <form className="mt-4 flex flex-wrap items-center gap-2.5 border-t border-border pt-4"
                onSubmit={async (event) => {
                  event.preventDefault();
                  if (await run('revise', () => reviseMovie(ids, instruction.trim()))) setInstruction('');
                }}>
                <Input value={instruction} maxLength={1000} onChange={(event) => setInstruction(event.target.value)} aria-label="What should change"
                  placeholder="Tell the planner what to change, for example: make it shorter" className="h-10 min-w-0 flex-1 basis-64" data-testid="movie-revise-input" />
                <Button type="submit" variant="outline" size="sm" disabled={!!busy || !instruction.trim()} data-testid="movie-revise">Plan again</Button>
                <span className="text-small text-muted-foreground">Free. It replaces this plan.</span>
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
              <MovieItemPanel key={`${selected.itemId}-${movie.timelineVersion}`} item={selected} formats={formats} portrait={movie.aspects?.[0] === '9:16'}
                editable={editable} disabled={!!busy}
                onSaveLine={(item, text) => run('line', () => updateMovieLine(ids, item.itemId, text))}
                onTrim={(item, trimStartMs, trimEndMs) => saveTimeline(timelineItems(items.map((other) => (
                  other === item ? { ...item, trimStartMs, trimEndMs } : other
                ))))}
                onChange={(item, change) => run('change', () => changeMovieItem(ids, item.itemId, { timelineVersion: movie.timelineVersion, ...change }))}
                onUndo={(item) => run('undo', () => undoMovieItem(ids, item.itemId, movie.timelineVersion))} />
            )}
            {editsParts && (
              <MovieSoundPanel key={JSON.stringify(movie.audio)} audio={movie.audio} musicAvailable={formats.musicAvailable} disabled={!!busy}
                onSave={(change) => run('sound', () => changeMovieAudio(ids, { timelineVersion: movie.timelineVersion, ...change }))} />
            )}
            {movie.brief?.summary && (
              <section className={card}>
                <h2 className="text-control font-medium text-foreground">How Airabook read your {fromIdea ? 'idea' : 'book'}</h2>
                <p className="mt-1 text-control text-muted-foreground">{movie.brief.summary}</p>
              </section>
            )}
          </div>
        </div>
      )}

      <MovieVersions movie={movie} own={own} restorable={isMovieEditable(movie) || status === 'CANCELLED'} disabled={!!busy}
        onRestore={(exportId) => run('restore', () => restoreMovieVersion(ids, exportId))}
        onDelete={(exportId) => run('delete-version', () => deleteMovieVersion(ids, exportId))} />

      <AddPageDialog open={!!adding} onOpenChange={(open) => setAdding(open ? {} : null)} afterItemId={adding?.afterItemId} error={error}
        bookId={bookId} movie={movie} formats={formats} disabled={!!busy} onAdd={canEditParts(formats) ? addPart : addItem} />
    </div>
  );
};

/** One movie or short: its plan and price, its clips while they are made, and the finished file. */
export default function MovieDetail() {
  const { bookId, movieId } = useParams();
  const { movie, loading, error, reload, setMovie } = useMovie(bookId, movieId);
  return (
    <PageContent>
      {movie && <MovieView key={movie.movieId} bookId={bookId} movie={movie} setMovie={setMovie} reload={reload} />}
      {!movie && (
        <div data-testid="movie-missing">
          {loading || !error ? <LoadingState label="Loading video…" /> : (
            <ErrorState title="This video could not be opened" description={error.message}>
              <Button variant="outline" onClick={() => reload()}>Try again</Button>
              <Button variant="appPrimary" asChild><Link to="/movies">Back to videos</Link></Button>
            </ErrorState>
          )}
        </div>
      )}
    </PageContent>
  );
}
