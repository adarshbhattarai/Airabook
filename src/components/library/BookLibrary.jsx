import React, { useRef } from 'react';
import { ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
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
  const list = lists[scope];
  const { pager } = list;

  const turnPage = async (turn) => {
    await turn();
    topRef.current?.scrollIntoView({ block: 'nearest' });
  };

  return (
    <section aria-label="Library" data-testid="library" className="space-y-5">
      <div ref={topRef} role="tablist" aria-label="Library" className="flex scroll-mt-24 gap-6 border-b border-app-gray-100">
        {TABS.map((tab) => {
          const active = tab.scope === scope;
          const { total } = lists[tab.scope];
          return (
            <button
              key={tab.scope}
              type="button"
              role="tab"
              aria-selected={active}
              data-testid={`library-tab-${tab.scope}`}
              onClick={() => onScopeChange(tab.scope)}
              className={cn(
                '-mb-px border-b-2 pb-3 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-app-iris',
                active ? 'border-app-iris text-app-gray-900' : 'border-transparent text-app-gray-600 hover:text-app-gray-900',
              )}
            >
              {tab.label}{total !== null && <span className="ml-1.5 font-normal text-app-gray-600">{total}</span>}
            </button>
          );
        })}
      </div>

      {list.loading && (
        <div className={gridClassName} data-testid="library-loading" aria-busy="true">
          {Array.from({ length: pageSize }, (_, index) => (
            <div key={index} className={cn('animate-pulse rounded-2xl bg-app-gray-100', skeletonClassName)} />
          ))}
        </div>
      )}

      {list.failed && (
        <div data-testid="library-error" role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-app-gray-100 bg-white px-4 py-3 text-sm text-app-gray-900">
          Your books could not be loaded. Check your connection and try again.
          <Button data-testid="library-retry" variant="outline" size="sm" onClick={() => list.retry()}>Try again</Button>
        </div>
      )}

      {!list.loading && !list.failed && (list.total === 0 ? (
        <p data-testid="library-empty" className="rounded-2xl border border-app-gray-100 bg-white px-4 py-8 text-center text-sm text-app-gray-600">
          {TABS.find((tab) => tab.scope === scope).empty}
        </p>
      ) : (
        <div data-testid="library-grid" className={gridClassName}>
          {list.books.map((book) => <React.Fragment key={book.bookId}>{renderBook(book)}</React.Fragment>)}
        </div>
      ))}

      {pager.pageCount > 1 && (
        <nav aria-label="Library pages" className="flex flex-wrap items-center justify-between gap-3 border-t border-app-gray-100 pt-4">
          <p data-testid="library-range" aria-live="polite" className="text-sm text-app-gray-600">
            {list.nextFailed
              ? 'The next page could not be loaded. Try again.'
              : `${pager.first}–${pager.last} of ${list.total} books`}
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
            <span className="text-sm text-app-gray-600">Page {list.pageIndex + 1} of {pager.pageCount}</span>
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
