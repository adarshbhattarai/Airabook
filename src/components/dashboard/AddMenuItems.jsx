import React from 'react';
import { ArrowLeft, BookText, ChevronRight, Sparkles } from 'lucide-react';
import { DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';

// The list changes inside the open menu, so the keyboard has to be put on an item of the new list.
const focusItem = (element) => element?.focus();

/** What the "+" menu of the dashboard adds to a message, besides files. */
export const AddMenuItems = ({ focusContext, hasBooks, onShowBooks, onSurprise }) => (
  <>
    <DropdownMenuSeparator />
    <DropdownMenuItem
      ref={focusContext ? focusItem : undefined}
      disabled={!hasBooks}
      onSelect={(event) => { event.preventDefault(); onShowBooks(); }}
      className="cursor-pointer"
      data-testid="composer-add-context"
    >
      <BookText aria-hidden="true" className="mr-2 h-4 w-4 shrink-0" />
      Add Context
      <ChevronRight aria-hidden="true" className="ml-auto h-4 w-4 text-muted-foreground" />
    </DropdownMenuItem>
    {onSurprise && (
      <DropdownMenuItem onSelect={onSurprise} className="cursor-pointer" data-testid="composer-surprise">
        <Sparkles aria-hidden="true" className="mr-2 h-4 w-4 shrink-0" />
        Surprise me
      </DropdownMenuItem>
    )}
  </>
);

/** The books to choose from, in the place of the "+" menu's own list. */
export const AddMenuBooks = ({ books, onBack, onPick }) => (
  <>
    <DropdownMenuItem ref={focusItem} onSelect={(event) => { event.preventDefault(); onBack(); }} className="cursor-pointer" data-testid="composer-context-back">
      <ArrowLeft aria-hidden="true" className="mr-2 h-4 w-4 shrink-0" />
      Back
    </DropdownMenuItem>
    <DropdownMenuSeparator />
    <div className="max-h-56 overflow-y-auto">
      {books.map((book) => (
        <DropdownMenuItem key={book.bookId} onSelect={() => onPick(book)} className="cursor-pointer">
          <BookText aria-hidden="true" className="mr-2 h-4 w-4 shrink-0" />
          <span className="truncate">{book.title}</span>
        </DropdownMenuItem>
      ))}
    </div>
  </>
);
