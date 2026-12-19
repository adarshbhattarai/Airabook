import React from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, Loader2 } from 'lucide-react';
import { bookProgressLabel } from '@/lib/fileBooks';

// The books a file was imported into, for the My files table: a link per book, or the import's progress.
export default function FileBookLinks({ books }) {
  if (!books.length) return <span className="text-app-gray-400">—</span>;
  return <ul className="min-w-0 space-y-1" data-testid="file-book-links">
    {books.map((book) => <li key={book.bookId} className="flex min-w-0 items-center gap-1.5">
      {book.running
        ? <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-app-iris" aria-hidden="true" />
        : <BookOpen className="h-3.5 w-3.5 shrink-0 text-app-iris" aria-hidden="true" />}
      {book.canOpen
        ? <Link to={`/book/${encodeURIComponent(book.bookId)}`} data-testid="file-book-link" title={`Open ${book.title}`}
            className="truncate rounded-sm font-medium text-app-iris hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-app-iris">{book.title}</Link>
        : <span className="truncate text-app-gray-700" title={book.title}>{book.title}</span>}
      {book.running && <span className="sr-only">{bookProgressLabel(book)}</span>}
    </li>)}
    {books.some((book) => book.running) && <li className="text-xs text-app-gray-500" data-testid="file-book-progress">
      {bookProgressLabel(books.find((book) => book.running))}</li>}
  </ul>;
}
