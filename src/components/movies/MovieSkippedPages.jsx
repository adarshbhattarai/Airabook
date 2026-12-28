import React from 'react';
import { Button } from '@/components/ui/button';
import { formatCredits } from '@/lib/movies';

/** The pages the plan left out and why, each with a button to use it after all. */
export default function MovieSkippedPages({ pages, editable, disabled, credits, onAdd }) {
  if (!pages?.length) return null;
  return (
    <details className="mt-4 border-t border-border pt-4" data-testid="movie-skipped">
      <summary className="cursor-pointer text-control font-medium text-foreground">Pages not used · {pages.length}</summary>
      <ul className="mt-2 max-h-72 space-y-2 overflow-y-auto">
        {pages.map((page) => (
          <li key={page.pageId} className="flex items-center justify-between gap-3 text-control">
            <span className="min-w-0">
              <span className="block truncate text-foreground">{page.title || 'Untitled page'}</span>
              <span className="block text-small text-muted-foreground">{page.reason}</span>
            </span>
            {editable && (
              <Button variant="outline" size="sm" className="h-8 shrink-0 text-small" disabled={disabled} data-testid={`movie-include-${page.pageId}`}
                onClick={() => onAdd({ kind: 'MANIM_CLIP', chapterId: page.chapterId, pageId: page.pageId })}>
                Use{credits > 0 ? ` · ${formatCredits(credits)} cr` : ''}
              </Button>
            )}
          </li>
        ))}
      </ul>
    </details>
  );
}
