import React, { useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, Loader2 } from 'lucide-react';
import { LoadError, Status, retryPart, useReplacedVersion } from '@/components/publish/publicationParts';
import { Button } from '@/components/ui/button';
import { clampPage } from '@/lib/publications';
import { convertToEmulatorURL } from '@/lib/pageUtils';
import { getPublicationPage } from '@/services/publicationsService';

const pageQuery = (publication, number) => ({
  queryKey: ['publication-page', publication.id, publication.versionId, number],
  queryFn: () => getPublicationPage(publication, number),
  staleTime: Infinity,
  retry: retryPart,
});

/** A page's title, then its photos and videos, then its words. */
const PublishedPage = ({ page }) => {
  const several = page.media?.length > 1;
  const mediaClass = several ? 'w-full rounded-card' : 'mx-auto max-h-[75vh] max-w-full rounded-card';
  return (
    <>
      {page.title && <h2 className="mb-6 font-[family-name:var(--font-book)] text-heading font-medium leading-8 tracking-[-0.02em] [overflow-wrap:anywhere]">{page.title}</h2>}
      {page.media?.length > 0 && (
        <div className={`mb-8 grid items-start gap-3 ${several ? 'sm:grid-cols-2' : ''}`}>
          {page.media.map((item) => (item.type === 'video'
            ? <video key={item.url} src={convertToEmulatorURL(item.url)} controls preload="metadata" className={mediaClass} />
            : <img key={item.url} src={convertToEmulatorURL(item.url)} alt="" className={mediaClass} />))}
        </div>
      )}
      {/* Cleaned by functions/services/publicationService.js, the only writer of this field. */}
      <div className="publication-page" dangerouslySetInnerHTML={{ __html: page.html }} />
    </>
  );
};

/** Reads a published book one page at a time. `children` is the book's title block. */
export default function BookReader({ publication, reload, reloading, children }) {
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
    <div className="mx-auto max-w-[700px] lg:grid lg:max-w-none lg:grid-cols-[minmax(0,700px)] lg:justify-center lg:gap-x-14 lg:has-[nav]:grid-cols-[180px_minmax(0,700px)]">
      <div className="lg:col-start-[-2]">{children}</div>
      <div className="mt-8 border-t border-border lg:col-start-[-2]" />
      {chapters.length > 1 && (
        <nav aria-label="Chapters" className="max-lg:max-h-44 max-lg:overflow-y-auto max-lg:border-b max-lg:border-border max-lg:py-4 lg:-ml-2.5 lg:sticky lg:top-24 lg:col-start-1 lg:row-start-3 lg:mt-9 lg:max-h-[75vh] lg:self-start lg:overflow-y-auto">
          <h2 className="mb-1.5 px-2.5 text-small text-muted-foreground">Chapters</h2>
          <ol className="space-y-px">
            {chapters.map((chapter) => (
              <li key={chapter.part}>
                <button
                  type="button"
                  aria-current={chapter === currentChapter ? 'true' : undefined}
                  onClick={() => open(chapter.part)}
                  className={`w-full rounded-control px-2.5 py-1.5 text-left text-control [overflow-wrap:anywhere] hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${chapter === currentChapter ? 'bg-accent font-medium text-foreground' : 'text-muted-foreground'}`}
                >
                  {chapter.title}
                </button>
              </li>
            ))}
          </ol>
        </nav>
      )}
      <article ref={top} className="min-w-0 scroll-mt-14 pt-9 lg:col-start-[-2] lg:row-start-3" data-testid="publication-reader">
        <div className="min-h-[50vh]">
          {isPending || (isError && reloading) ? <Status><Loader2 className="h-4 w-4 animate-spin" />Loading page…</Status>
            : isError ? <LoadError message="This page couldn't be loaded." retry={retry} />
              : <PublishedPage page={page} />}
        </div>
        <div className="mt-12 flex items-center justify-between gap-3 border-t border-border pt-4">
          <Button type="button" variant="ghost" className="-ml-3" disabled={number <= 1} onClick={() => open(number - 1)}>
            <ArrowLeft aria-hidden="true" className="mr-2 h-4 w-4" />Previous
          </Button>
          <span className="text-control text-muted-foreground" aria-live="polite">Page {number} of {total}</span>
          <Button type="button" variant="ghost" className="-mr-3" disabled={number >= total} onClick={() => open(number + 1)}>
            Next<ArrowRight aria-hidden="true" className="ml-2 h-4 w-4" />
          </Button>
        </div>
      </article>
    </div>
  );
}
