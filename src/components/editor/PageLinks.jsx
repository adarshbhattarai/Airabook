import React from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';

const linkStyle = 'flex min-w-0 max-w-[48%] items-center gap-2 rounded-control py-1.5 text-small text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

/** Previous and next page at the end of a writing page. */
export default function PageLinks({ pageIndex, totalPages, previousName, nextName, onNavigate }) {
  return (
    <nav aria-label={`Around page ${pageIndex + 1}`} className="writing-page-links flex items-center justify-between gap-4">
      {pageIndex > 0 && (
        <button type="button" className={linkStyle} aria-label={`Previous page: ${previousName || 'Untitled page'}`} onClick={() => onNavigate('prev')}>
          <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">{previousName || 'Untitled page'}</span>
        </button>
      )}
      {pageIndex < totalPages - 1 && (
        <button type="button" className={`${linkStyle} ml-auto`} aria-label={`Next page: ${nextName || 'Untitled page'}`} onClick={() => onNavigate('next')}>
          <span className="truncate">{nextName || 'Untitled page'}</span>
          <ArrowRight aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
        </button>
      )}
    </nav>
  );
}
