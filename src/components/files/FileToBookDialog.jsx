import React from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, dialogCardClass } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Switch } from '@/components/ui/switch';

/** Turns a file into a new book, or adds it to an existing one. `form` comes from `useFileToBook`. */
export default function FileToBookDialog({ form, accessibleBooks }) {
  const {
    executeFile, setExecuteFile, submitExecute, executing, executeError, setExecuteError,
    destinationType, setDestinationType, newBookTitle, setNewBookTitle, sourceLanguage, setSourceLanguage,
    translateToEnglish, setTranslateToEnglish, selectedBookId, setSelectedBookId, selectedChapterId, setSelectedChapterId,
    chapters, chaptersLoading, chaptersError, setChapterAttempt,
  } = form;
  return (
    <Dialog open={!!executeFile} onOpenChange={(open) => { if (!open && !executing) { setExecuteFile(null); setExecuteError(''); } }}>
      <DialogContent className={`${dialogCardClass} max-w-xl`}>
        <DialogHeader className="!text-left">
          <DialogTitle>Create or add to a book</DialogTitle>
          <DialogDescription className="break-words">Process “{executeFile?.name}” and turn its contents into book pages. The original file stays in My files.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submitExecute} className="mt-3 space-y-4">
          <fieldset className="space-y-3">
            <legend className="mb-2 text-control font-semibold text-foreground">Where should the content go?</legend>
            <label className={`flex cursor-pointer gap-3 rounded-card border p-3 transition-colors ${destinationType === 'NEW_BOOK' ? 'border-primary bg-accent' : 'border-border hover:bg-accent'}`}>
              <input type="radio" name="pdf-destination" disabled={executing} value="NEW_BOOK" checked={destinationType === 'NEW_BOOK'} onChange={() => setDestinationType('NEW_BOOK')} className="mt-1 accent-primary" />
              <span className="min-w-0 flex-1"><span className="block text-control font-medium text-foreground">Create a new book</span><span className="mt-0.5 block text-small text-muted-foreground">Create a book using this document.</span></span>
            </label>
            <label className={`flex gap-3 rounded-card border p-3 transition-colors ${accessibleBooks.length ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'} ${destinationType === 'EXISTING_BOOK' ? 'border-primary bg-accent' : 'border-border hover:bg-accent'}`}>
              <input type="radio" name="pdf-destination" value="EXISTING_BOOK" checked={destinationType === 'EXISTING_BOOK'} onChange={() => setDestinationType('EXISTING_BOOK')} disabled={executing || !accessibleBooks.length} className="mt-1 accent-primary" />
              <span className="min-w-0 flex-1"><span className="block text-control font-medium text-foreground">Add to an existing book</span><span className="mt-0.5 block text-small text-muted-foreground">Choose a book and chapter for the new pages.</span></span>
            </label>
          </fieldset>

          {destinationType === 'NEW_BOOK'
            ? <label className="block text-control font-medium text-foreground">New book title<Input autoFocus disabled={executing} value={newBookTitle} onChange={(event) => setNewBookTitle(event.target.value)} maxLength={120} placeholder="Book title" className="mt-1.5" /></label>
            : <label className="block text-control font-medium text-foreground">Select a book<NativeSelect value={selectedBookId} onChange={(event) => setSelectedBookId(event.target.value)} disabled={executing || !accessibleBooks.length} className="mt-1.5"><option value="">Choose a book</option>{accessibleBooks.map((book) => <option key={book.bookId} value={book.bookId}>{book.title}</option>)}</NativeSelect>{!accessibleBooks.length && <span className="mt-1 block text-small text-muted-foreground">No books are available in this workspace.</span>}</label>}

          {destinationType === 'EXISTING_BOOK' && <div className="space-y-3">
            <label className="block text-control font-medium">Select a chapter<NativeSelect value={selectedChapterId} onChange={(event) => setSelectedChapterId(event.target.value)} disabled={executing || chaptersLoading || !selectedBookId || !!chaptersError} className="mt-1.5"><option value="">{chaptersLoading ? 'Loading chapters…' : 'Create a new chapter'}</option>{chapters.map((chapter) => <option key={chapter.id} value={chapter.id}>{chapter.title}</option>)}</NativeSelect></label>
            {!chaptersLoading && !chaptersError && !chapters.length && selectedBookId && <p className="text-small text-muted-foreground">This book has no chapters yet. A new chapter will be created.</p>}
            {chaptersError && <p role="alert" className="text-control text-destructive">{chaptersError} <button type="button" onClick={() => setChapterAttempt((attempt) => attempt + 1)} className="underline">Retry</button></p>}
          </div>}
          <fieldset className="space-y-3 rounded-card border border-border p-3">
            <legend className="px-1 text-control font-semibold text-foreground">Language</legend>
            <label className="block text-control font-medium text-foreground">Original language<NativeSelect value={sourceLanguage} onChange={(event) => setSourceLanguage(event.target.value)} disabled={executing} className="mt-1.5"><option value="en">English</option><option value="ne">Nepali</option></NativeSelect></label>
            <div className="flex items-center justify-between gap-3">
              <label htmlFor="translate-to-english" className="text-control font-medium text-foreground">Translate to English</label>
              <Switch id="translate-to-english" checked={translateToEnglish} onCheckedChange={setTranslateToEnglish} disabled={executing} aria-describedby="translation-description" />
            </div>
            <p id="translation-description" className="text-small text-muted-foreground">{translateToEnglish ? 'Create the new pages in English.' : 'Keep the new pages in the original language.'}</p>
          </fieldset>
          {executeError && <p role="alert" className="rounded-control border border-destructive/30 px-3 py-2 text-control text-destructive">{executeError}</p>}
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" disabled={executing} onClick={() => setExecuteFile(null)}>Cancel</Button>
            <Button type="submit" disabled={executing || !executeFile || (destinationType !== 'NEW_BOOK' && !selectedBookId) || (destinationType === 'EXISTING_BOOK' && (chaptersLoading || !!chaptersError))}>
              {executing ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Starting…</> : 'Generate'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
