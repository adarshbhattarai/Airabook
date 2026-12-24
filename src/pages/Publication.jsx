import React, { useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Helmet } from 'react-helmet';
import { ArrowLeft, ArrowRight, Link2, Loader2, Play } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/use-toast';
import { useAuth } from '@/context/AuthContext';
import PublicationCover from '@/components/publish/PublicationCover';
import { getPublication, getPublicationPage, listPublicationClips } from '@/services/publicationsService';
import { clampPage, publicationLength } from '@/lib/publications';
import { convertToEmulatorURL } from '@/lib/pageUtils';

const retryPart = (failures, error) => !error.replaced && failures < 2;

const pageQuery = (publication, number) => ({
  queryKey: ['publication-page', publication.id, publication.versionId, number],
  queryFn: () => getPublicationPage(publication, number),
  staleTime: Infinity,
  retry: retryPart,
});

const Status = ({ children }) => (
  <p role="status" className="flex items-center justify-center gap-2 py-20 text-sm text-muted-foreground">{children}</p>
);

const LoadError = ({ message, retry }) => (
  <div role="alert" className="py-20 text-center text-sm">
    <p>{message}</p>
    <Button type="button" size="sm" variant="outline" className="mt-3" onClick={retry}>Try again</Button>
  </div>
);

/** Loads the publication again when its open version was replaced. Returns what "Try again" should do. */
function useReplacedVersion({ error, refetch }, reload) {
  useEffect(() => {
    if (error?.replaced) reload();
  }, [error, reload]);
  return error?.replaced ? reload : refetch;
}

function BookReader({ publication, reload, reloading }) {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const top = useRef(null);
  const total = publication.partCount;
  const number = clampPage(searchParams.get('page'), total);
  const pageResult = useQuery(pageQuery(publication, number));
  const { data: page, isPending, isError } = pageResult;
  const retry = useReplacedVersion(pageResult, reload);
  const chapters = publication.contents || [];
  const currentChapter = chapters.filter((chapter) => chapter.part <= number).pop();

  useEffect(() => {
    if (page && number < total) queryClient.prefetchQuery(pageQuery(publication, number + 1));
  }, [page, number, total, publication, queryClient]);

  const open = (next) => {
    setSearchParams({ page: String(next) }, { replace: true });
    top.current?.scrollIntoView({ block: 'start' });
  };

  return (
    <div ref={top} className="mt-10 flex scroll-mt-20 flex-col gap-8 lg:flex-row lg:items-start">
      {chapters.length > 1 && (
        <nav aria-label="Chapters" className="lg:sticky lg:top-20 lg:max-h-[80vh] lg:w-60 lg:shrink-0 lg:overflow-y-auto">
          <h2 className="mb-2 text-sm font-semibold">Chapters</h2>
          <ol className="space-y-1">
            {chapters.map((chapter) => (
              <li key={chapter.part}>
                <button
                  type="button"
                  aria-current={chapter === currentChapter ? 'true' : undefined}
                  onClick={() => open(chapter.part)}
                  className={`w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-accent ${chapter === currentChapter ? 'bg-accent font-semibold' : 'text-muted-foreground'}`}
                >
                  {chapter.title}
                </button>
              </li>
            ))}
          </ol>
        </nav>
      )}
      <article className="min-w-0 flex-1" data-testid="publication-reader">
        <div className="min-h-[50vh] rounded-2xl border border-border bg-card px-6 py-8 sm:px-12 sm:py-12">
          {isPending || (isError && reloading) ? <Status><Loader2 className="h-4 w-4 animate-spin" />Loading page…</Status>
            : isError ? <LoadError message="This page couldn't be loaded." retry={retry} />
              : (
                <div className="mx-auto max-w-[68ch]">
                  {page.title && <h2 className="mb-6 text-2xl font-semibold tracking-tight">{page.title}</h2>}
                  {page.media?.length > 0 && (
                    <div className={`mb-8 grid gap-3 ${page.media.length > 1 ? 'sm:grid-cols-2' : ''}`}>
                      {page.media.map((item) => (item.type === 'video'
                        ? <video key={item.url} src={convertToEmulatorURL(item.url)} controls preload="metadata" className="w-full rounded-xl" />
                        : <img key={item.url} src={convertToEmulatorURL(item.url)} alt="" className="w-full rounded-xl" />))}
                    </div>
                  )}
                  {/* Cleaned by functions/services/publicationService.js, the only writer of this field. */}
                  <div className="publication-page" dangerouslySetInnerHTML={{ __html: page.html }} />
                </div>
              )}
        </div>
        <div className="mt-5 flex items-center justify-between gap-3">
          <Button type="button" size="sm" variant="outline" disabled={number <= 1} onClick={() => open(number - 1)}>
            <ArrowLeft aria-hidden="true" className="mr-2 h-4 w-4" />Previous
          </Button>
          <span className="text-sm text-muted-foreground" aria-live="polite">Page {number} of {total}</span>
          <Button type="button" size="sm" variant="outline" disabled={number >= total} onClick={() => open(number + 1)}>
            Next<ArrowRight aria-hidden="true" className="ml-2 h-4 w-4" />
          </Button>
        </div>
      </article>
    </div>
  );
}

function MoviePlayer({ publication, reload }) {
  const [index, setIndex] = useState(0);
  const [started, setStarted] = useState(false);
  const [failed, setFailed] = useState(false);
  const clipsResult = useQuery({
    queryKey: ['publication-clips', publication.id, publication.versionId],
    queryFn: () => listPublicationClips(publication),
    staleTime: Infinity,
    retry: retryPart,
  });
  const { data: clips, isPending, isError } = clipsResult;
  const retry = useReplacedVersion(clipsResult, reload);
  const clip = clips?.[index];

  const play = (next) => {
    setFailed(false);
    setStarted(true);
    setIndex(next);
  };

  return (
    <div className="mt-8" data-testid="publication-player">
      <div className="relative aspect-video overflow-hidden rounded-2xl bg-black">
        {started && clip && !failed ? (
          <video
            key={`${index}-${clip.url}`}
            src={convertToEmulatorURL(clip.url)}
            aria-label={clip.title}
            controls
            autoPlay
            playsInline
            className="h-full w-full object-contain"
            onEnded={() => { if (index < clips.length - 1) play(index + 1); }}
            onError={() => setFailed(true)}
          />
        ) : (
          <>
            <PublicationCover title={publication.title} coverUrl={publication.coverUrl} size="large" className="h-full w-full" />
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/40 text-white">
              {isError || failed ? (
                <>
                  <p className="font-semibold">{failed ? 'This clip could not play.' : "The movie couldn't be loaded."}</p>
                  <Button type="button" size="sm" variant="secondary" onClick={() => (failed ? play(index) : retry())}>Try again</Button>
                </>
              ) : (
                <button
                  type="button"
                  aria-label="Play movie"
                  disabled={isPending}
                  onClick={() => play(index)}
                  className="flex h-16 w-16 items-center justify-center rounded-full bg-white text-black shadow-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
                >
                  {isPending ? <Loader2 className="h-6 w-6 animate-spin" /> : <Play className="ml-1 h-7 w-7" fill="currentColor" />}
                </button>
              )}
            </div>
          </>
        )}
      </div>
      {clips?.length > 1 && (
        <ol className="mt-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {clips.map((item, position) => (
            <li key={item.index}>
              <button
                type="button"
                aria-current={position === index ? 'true' : undefined}
                onClick={() => play(position)}
                className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left text-sm hover:bg-accent ${position === index ? 'border-primary font-semibold' : 'border-border'}`}
              >
                <span className="w-5 shrink-0 text-right tabular-nums text-muted-foreground">{position + 1}</span>
                <span className="truncate">{item.title}</span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

/** The public page of a published book or movie. Opens without an account. */
export default function Publication() {
  const { publicationId } = useParams();
  const { user } = useAuth();
  const { toast } = useToast();
  const { data: publication, isPending, isFetching, isError, refetch } = useQuery({
    queryKey: ['publication', publicationId],
    queryFn: () => getPublication(publicationId),
  });

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${window.location.pathname}`);
      toast({ title: 'Link copied' });
    } catch {
      toast({ title: 'The link could not be copied', description: 'Copy it from the address bar instead.', variant: 'destructive' });
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-20 border-b border-border bg-background">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-8">
          {user ? (
            <Button asChild size="sm" variant="ghost">
              <Link to="/dashboard"><ArrowLeft aria-hidden="true" className="mr-2 h-4 w-4" />Dashboard</Link>
            </Button>
          ) : <Link to="/" className="text-lg font-semibold">Airabook</Link>}
          <div className="flex items-center gap-2">
            {publication && (
              <Button type="button" size="sm" variant="outline" onClick={copyLink} data-testid="publication-copy-link">
                <Link2 aria-hidden="true" className="mr-2 h-4 w-4" />Copy link
              </Button>
            )}
            {!user && <Button asChild size="sm" variant="appPrimary"><Link to="/signup">Make your own</Link></Button>}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-20 pt-10 sm:px-8">
        {isPending ? <Status><Loader2 className="h-4 w-4 animate-spin" />Loading…</Status>
          : isError ? <LoadError message="This couldn't be loaded." retry={refetch} />
            : !publication ? (
              <div className="py-20 text-center" data-testid="publication-missing">
                <h1 className="text-2xl font-semibold">This isn't public</h1>
                <p className="mt-2 text-muted-foreground">Its author may have made it private or deleted it.</p>
              </div>
            ) : (
              <>
                <Helmet>
                  <title>{`${publication.title} by ${publication.authorName} | Airabook`}</title>
                  {publication.description && <meta name="description" content={publication.description} />}
                </Helmet>
                <h1 className="max-w-[24ch] text-balance text-4xl font-semibold leading-tight tracking-tight">{publication.title}</h1>
                <p className="mt-3 text-muted-foreground">
                  {publication.kind === 'movie' ? 'Movie' : 'Book'} by {publication.authorName} · {publicationLength(publication.kind, publication.partCount)}
                </p>
                {publication.description && <p className="mt-4 max-w-[65ch] text-lg leading-relaxed">{publication.description}</p>}
                {publication.kind === 'movie'
                  ? <MoviePlayer key={publication.versionId} publication={publication} reload={refetch} />
                  : <BookReader key={publication.versionId} publication={publication} reload={refetch} reloading={isFetching} />}
              </>
            )}
      </main>
    </div>
  );
}
