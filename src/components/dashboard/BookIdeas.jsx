import React from 'react';
import { ArrowRight, BookOpen, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';

export const BOOK_IDEAS = [
  'A mystery novel set in 1920s Paris',
  'A sci-fi guide to galaxy hitchhiking',
  'A cookbook for college students',
];

/** Ideas under the empty composer. Picking one fills the composer; Surprise me sends right away. */
const BookIdeas = ({ onPick, onSurprise, disabled }) => (
  <section aria-labelledby="book-ideas-heading" className="mt-7">
    <div className="mb-1 flex items-center justify-between gap-3">
      <h2 id="book-ideas-heading" className="text-control font-medium text-muted-foreground">Try an idea</h2>
      <Button type="button" variant="ghost" size="sm" className="-mr-2.5 max-md:h-10" onClick={onSurprise} disabled={disabled}>
        <Sparkles aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" />
        Surprise me
      </Button>
    </div>
    <ul className="divide-y divide-border border-y border-border">
      {BOOK_IDEAS.map((idea) => (
        <li key={idea}>
          <button
            type="button"
            onClick={() => onPick(idea)}
            className="group flex min-h-[44px] w-full items-center gap-3 px-2 py-2.5 text-left text-body text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          >
            <BookOpen aria-hidden="true" className="h-4 w-4 shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-1">{idea}</span>
            <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
          </button>
        </li>
      ))}
    </ul>
  </section>
);

export default BookIdeas;
