import React, { useId, useRef } from 'react';
import { BookOpen, ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';
import { EmptyState, ErrorState } from '@/components/app/PageStates';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';

const TABS = [
  { scope: 'owned', label: 'My books', empty: 'You have not created any books yet.' },
  { scope: 'shared', label: 'Shared with me', empty: 'No one has shared a book with you yet.' },
];

/**
 * Paginated library grid with a tab for own books and one for shared books. `lists` holds a
 * `useLibraryBooks` result for each scope; `renderBook` draws one card.
 */
const BookLibrary = ({ lists, scope, onScopeChange, pageSize, gridClassName, skeletonClassName, renderBook }) => {
  const topRef = useRef(null);
  const panelId = useId();
  const list = lists[scope];
  const { pager } = list;

  const turnPage = async (turn) => {
    await turn();
    topRef.current?.scrollIntoView({ block: 'nearest' });
  };

  return (
    <section aria-label="Library" data-testid="library">
      <Tabs variant="pill" value={scope} onValueChange={onScopeChange} className="mb-5">
        <TabsList ref={topRef} aria-label="Library" className="scroll-mt-24">
          {TABS.map((tab) => (
            <TabsTrigger key={tab.scope} value={tab.scope} count={lists[tab.scope].total} data-testid={`library-tab-${tab.scope}`} aria-controls={panelId}>
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <div id={panelId} role="tabpanel" aria-label={TABS.find((tab) => tab.scope === scope).label}>
        {list.loading && (
          <div className={gridClassName} data-testid="library-loading" aria-busy="true">
            {Array.from({ length: pageSize }, (_, index) => (
              <div key={index} className={cn('animate-pulse rounded-card bg-muted motion-reduce:animate-none', skeletonClassName)} />
            ))}
          </div>
        )}

        {list.failed && (
          <ErrorState data-testid="library-error" title="Your books could not be loaded" description="Check your connection and try again." onRetry={() => list.retry()} retryTestId="library-retry" />
        )}

        {!list.loading && !list.failed && (list.total === 0 ? (
          <EmptyState data-testid="library-empty" icon={BookOpen} title={TABS.find((tab) => tab.scope === scope).empty} />
        ) : (
          <div data-testid="library-grid" className={gridClassName}>
            {list.books.map((book) => <React.Fragment key={book.bookId}>{renderBook(book)}</React.Fragment>)}
          </div>
        ))}
      </div>

      {pager.pageCount > 1 && (
        <nav aria-label="Library pages" className="flex flex-wrap items-center justify-between gap-3 pt-7">
          <p data-testid="library-range" aria-live="polite" className="text-control text-muted-foreground">
            {list.nextFailed
              ? 'The next page could not be loaded. Try again.'
              : `${pager.first}–${pager.last} of ${list.listedTotal} books`}
          </p>
          <div className="flex items-center gap-3">
            <Button
              data-testid="library-previous"
              variant="outline"
              size="sm"
              disabled={!pager.hasPrevious}
              onClick={() => turnPage(list.goPrevious)}
            >
              <ChevronLeft aria-hidden="true" className="mr-1 h-4 w-4" />Previous
            </Button>
            <span className="text-control text-muted-foreground">Page {list.pageIndex + 1} of {pager.pageCount}</span>
            <Button
              data-testid="library-next"
              variant="outline"
              size="sm"
              disabled={!pager.hasNext || list.loadingNext}
              onClick={() => turnPage(list.goNext)}
            >
              Next{list.loadingNext
                ? <Loader2 aria-hidden="true" className="ml-1 h-4 w-4 animate-spin" />
                : <ChevronRight aria-hidden="true" className="ml-1 h-4 w-4" />}
            </Button>
          </div>
        </nav>
      )}
    </section>
  );
};

export default BookLibrary;
