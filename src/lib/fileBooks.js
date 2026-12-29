// Which books a My files file was imported into, as the user can see them.
// The file list returns one entry per book from the import jobs; a book the user can no longer open
// (deleted, or access removed) is hidden once its import has finished.

export const BOOK_IMPORT_RUNNING = ['QUEUED', 'EXTRACTING', 'GENERATING', 'WRITING'];

export function linkedBooks(file, accessibleBooks = []) {
  const known = new Map(accessibleBooks.map((book) => [String(book.bookId), book]));
  return (file?.books || []).flatMap((link) => {
    const bookId = String(link?.bookId || '');
    if (!bookId) return [];
    const status = String(link.status || '').toUpperCase();
    const running = BOOK_IMPORT_RUNNING.includes(status);
    const canOpen = known.has(bookId);
    const book = known.get(bookId);
    if (!running && !canOpen) return [];
    return [{
      bookId,
      title: book?.title || link.title || 'Untitled book',
      coverImage: book?.coverImage || book?.coverImageUrl || null,
      running,
      canOpen,
      completedPages: Number(link.completedPages) || 0,
      totalPages: Number(link.totalPages) || 0,
    }];
  });
}

export function bookProgressLabel(book) {
  if (!book.running) return '';
  return book.totalPages > 0 ? `Creating book · ${book.completedPages}/${book.totalPages} pages` : 'Creating book…';
}
