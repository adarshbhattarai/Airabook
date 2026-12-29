import React from 'react';
import { CreateVideoForm } from '@/components/movies/CreateVideoDialog';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, dialogCardClass } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { choiceClass } from '@/lib/movieClips';

const BookPicker = ({ books, bookId, onBookIdChange, prompt, onPromptChange, onCancel, onCreate }) => (
  <>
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
      <Button variant="outline" onClick={onCancel}>Cancel</Button>
      <Button variant="appPrimary" onClick={onCreate} disabled={!bookId}>Open movie workspace</Button>
    </div>
  </>
);

/**
 * Starts a movie from an idea alone, or picks the book to make one from. A prompt for a book goes along to the movie or
 * clip that follows. Without `formats` this account or server can only make movies from books.
 */
export default function CreateMovieDialog({ open, onOpenChange, formats, onCreated, ...picker }) {
  const close = () => onOpenChange(false);
  const hasBooks = picker.books.length > 0;
  const bookPicker = <BookPicker {...picker} onCancel={close} />;
  const ideaForm = formats && <CreateVideoForm formats={formats} onCancel={close} onCreated={onCreated} />;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={`${dialogCardClass} max-w-xl`} data-testid="movies-create-dialog">
        <DialogHeader className="!text-left">
          <DialogTitle className="text-section">Create new movie</DialogTitle>
          <DialogDescription className="text-control text-muted-foreground">
            {formats ? 'You see the plan and the price before anything is charged.' : 'Choose the book to make a movie from.'}
          </DialogDescription>
        </DialogHeader>
        {open && ideaForm && hasBooks && (
          <Tabs defaultValue="idea" className="mt-4">
            <TabsList aria-label="What to make it from">
              <TabsTrigger value="idea" data-testid="movies-create-tab-idea">From an idea</TabsTrigger>
              <TabsTrigger value="book" data-testid="movies-create-tab-book">From a book</TabsTrigger>
            </TabsList>
            <TabsContent value="idea" className="pt-0">{ideaForm}</TabsContent>
            <TabsContent value="book" className="pt-0">{bookPicker}</TabsContent>
          </Tabs>
        )}
        {open && ideaForm && !hasBooks && ideaForm}
        {open && !ideaForm && bookPicker}
      </DialogContent>
    </Dialog>
  );
}
