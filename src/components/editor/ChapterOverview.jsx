import React from 'react';
import { PlusCircle, Type } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function ChapterOverview({
  title,
  summary,
  pageCount,
  canEdit,
  isAddingPage,
  onViewPages,
  onAddPage,
  onExploreIdeas,
}) {
  return (
    <div className="chapter-writing-overview">
      <h3 className="mb-2 break-words text-title text-foreground">
        {title}
      </h3>
      <h2 className="text-body text-muted-foreground">{pageCount ? 'Pick up where you left off.' : 'A new chapter starts here.'}</h2>
      <p className="mt-1 max-w-sm text-control text-muted-foreground">Start a page, or work through an idea with your writing assistant.</p>

      {(summary || pageCount > 0) && (
        <section
          aria-label="Chapter summary"
          data-testid="chapter-summary"
          className="mt-6 w-full max-w-2xl rounded-card border border-border bg-card px-4 py-3.5 text-left"
        >
          <h4 className="text-control font-semibold text-foreground">Chapter summary</h4>
          {summary ? (
            <p className="mt-2 whitespace-pre-wrap text-control text-muted-foreground">{summary}</p>
          ) : (
            <p className="mt-2 text-control text-muted-foreground">A summary will appear here after your saved pages are processed.</p>
          )}
        </section>
      )}

      <div className="mt-6 flex flex-wrap justify-center gap-2">
      {/* Show "Go to Pages" button if pages exist */}
      {pageCount > 0 && (
        <Button
          data-testid="view-pages-btn"
          onClick={onViewPages}
          variant="outline"
        >
          <Type className="h-4 w-4 mr-2" />
          View Pages ({pageCount})
        </Button>
      )}

      {canEdit && (
        <Button data-testid="add-page-btn" onClick={onAddPage} variant={pageCount ? 'outline' : 'appPrimary'} disabled={isAddingPage}>
          <PlusCircle className="h-4 w-4 mr-2" />
          Add Page Manually
        </Button>
      )}

      </div>
      {canEdit && <div className="mt-6 flex items-center gap-4 text-sm">
        <button className="text-muted-foreground hover:text-foreground hover:underline" onClick={onExploreIdeas}>Explore chapter ideas</button>
      </div>}

    </div>
  );
}
