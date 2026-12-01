import React, { useState } from 'react';
import { PencilLine, Play } from 'lucide-react';

const palettes = [
  'from-[#1c2443] via-[#525e96] to-[#b99ac7]',
  'from-[#173c3a] via-[#437365] to-[#b4bd83]',
  'from-[#493541] via-[#985f55] to-[#e3b587]',
];

export default function MovieLibraryCard({ book, onOpen }) {
  const [failedCover, setFailedCover] = useState(null);
  const palette = palettes[Array.from(book.bookId).reduce((sum, char) => sum + char.charCodeAt(0), 0) % palettes.length];
  const hasCover = book.coverImage && failedCover !== book.coverImage;
  return (
    <article className="group min-w-0">
      <div className={`relative isolate aspect-video overflow-hidden rounded-xl bg-gradient-to-tr ${palette}`}>
        <div aria-hidden="true" className="absolute -right-8 -top-24 h-72 w-72 rounded-full border-[32px] border-white/10" />
        <div aria-hidden="true" className="absolute inset-0 flex items-center justify-center font-serif text-7xl italic text-white/45">{book.title.slice(0, 1)}</div>
        {hasCover && (
          <img loading="lazy" alt="" src={book.coverImage} onError={() => setFailedCover(book.coverImage)} className="absolute inset-0 h-full w-full object-cover" />
        )}
        <div className="absolute inset-0 bg-black/20" />
        <button
          type="button"
          aria-label={`Play movie: ${book.title}`}
          data-testid={`movies-book-card-${book.bookId}`}
          onClick={() => onOpen(book.bookId, 'play')}
          className="absolute inset-0 flex items-center justify-center focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white"
        >
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white text-[#14151c] shadow-lg transition group-hover:scale-105">
            <Play aria-hidden="true" size={24} fill="currentColor" className="ml-0.5" />
          </span>
        </button>
        <button
          type="button"
          aria-label={`Edit movie: ${book.title}`}
          onClick={() => onOpen(book.bookId, 'edit')}
          className="absolute right-2.5 top-2.5 inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-black/75 px-2.5 text-xs font-semibold text-white backdrop-blur-sm transition hover:bg-black focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          <PencilLine aria-hidden="true" size={14} />
          Edit
        </button>
      </div>
      <h2 className="mt-2.5 truncate text-base font-semibold text-app-gray-900">{book.title}</h2>
    </article>
  );
}
