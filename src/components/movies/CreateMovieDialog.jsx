import React from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, dialogCardClass } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { choiceClass } from '@/lib/movieClips';

/** Picks the book a new movie is made from. The prompt goes along to the movie or clip that follows. */
export default function CreateMovieDialog({ open, onOpenChange, books, bookId, onBookIdChange, prompt, onPromptChange, onCreate }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={`${dialogCardClass} max-w-xl`} data-testid="movies-create-dialog">
        <DialogHeader className="!text-left">
          <DialogTitle className="text-section">Create new movie</DialogTitle>
          <DialogDescription className="text-control text-muted-foreground">Choose the book to make a movie from.</DialogDescription>
        </DialogHeader>
        <div className="mt-5 grid max-h-72 gap-2 overflow-y-auto p-0.5 sm:grid-cols-2">
          {books.map((book) => (
            <button key={book.bookId} type="button" aria-pressed={bookId === book.bookId} onClick={() => onBookIdChange(book.bookId)}
              className={`${choiceClass(bookId === book.bookId)} min-w-0`}>
              <span className="block truncate text-control font-medium text-foreground">{book.title}</span>
              <span className="block text-small text-muted-foreground">Book movie workspace</span>
            </button>
          ))}
        </div>
        <div className="mt-5 space-y-2">
          <Label htmlFor="movies-create-prompt">Movie prompt</Label>
          <Textarea id="movies-create-prompt" value={prompt} onChange={(event) => onPromptChange(event.target.value)}
            placeholder="Example: Use calm pacing, simple diagrams, and minimal on-screen text." className="min-h-[110px]" />
        </div>
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant="appPrimary" onClick={onCreate} disabled={!bookId}>Open movie workspace</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
