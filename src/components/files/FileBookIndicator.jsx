import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { BookOpen, Loader2 } from 'lucide-react';
import { bookProgressLabel } from '@/lib/fileBooks';

const CARD_WIDTH = 256;
const safeCover = (url) => (typeof url === 'string' && /^https:\/\//i.test(url) ? url : null);

// A small circle beside a file's name when the file became a book. Hover or focus shows a card with the
// book; clicking the circle opens the book. The card is portaled so the table's scrolling never clips it.
export default function FileBookIndicator({ books, fileName }) {
  const navigate = useNavigate();
  const anchor = useRef(null);
  const closeTimer = useRef(null);
  const [position, setPosition] = useState(null);
  const openable = books.filter((book) => book.canOpen);
  const running = books.some((book) => book.running);

  useEffect(() => () => window.clearTimeout(closeTimer.current), []);
  useEffect(() => {
    if (!position) return undefined;
    const close = () => setPosition(null);
    const onKey = (event) => { if (event.key === 'Escape') close(); };
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
      window.removeEventListener('keydown', onKey);
    };
  }, [position]);

  if (!books.length) return null;

  const show = () => {
    window.clearTimeout(closeTimer.current);
    const rect = anchor.current?.getBoundingClientRect();
    if (!rect) return;
    const left = Math.max(8, Math.min(rect.left + rect.width / 2 - CARD_WIDTH / 2, window.innerWidth - CARD_WIDTH - 8));
    setPosition({ top: rect.bottom + 8, left });
  };
  const hideSoon = () => {
    window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => setPosition(null), 150);
  };
  const open = (book) => { setPosition(null); navigate(`/book/${encodeURIComponent(book.bookId)}`); };

  const label = openable.length
    ? `Open book ${openable[0].title}, made from ${fileName}`
    : `${fileName} is becoming a book. ${bookProgressLabel(books.find((book) => book.running))}`;

  return <>
    <button ref={anchor} type="button" data-testid="file-book-indicator" aria-label={label}
      onMouseEnter={show} onMouseLeave={hideSoon} onFocus={show} onBlur={hideSoon}
      onClick={() => { if (openable.length) open(openable[0]); }}
      className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-app-iris/10 text-app-iris ring-1 ring-app-iris/20 transition hover:bg-app-iris hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-app-iris">
      {running && !openable.length ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />}
    </button>
    {position && createPortal(
      <div role="tooltip" data-testid="file-book-card" onMouseEnter={show} onMouseLeave={hideSoon}
        style={{ position: 'fixed', top: position.top, left: position.left, width: CARD_WIDTH }}
        className="z-[60] rounded-xl border border-border bg-card p-2 text-foreground shadow-appCard">
        <p className="px-2 pb-1 pt-0.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          {books.length > 1 ? 'Books made from this file' : 'Book made from this file'}</p>
        <ul className="space-y-1">
          {books.map((book) => {
            const cover = safeCover(book.coverImage);
            const body = <>
              <span className="flex h-12 w-9 shrink-0 items-center justify-center overflow-hidden rounded-md bg-app-iris/10 text-app-iris">
                {cover ? <img src={cover} alt="" className="h-full w-full object-cover" /> : <BookOpen className="h-4 w-4" aria-hidden="true" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{book.title}</span>
                <span className="block text-xs text-muted-foreground">{book.running ? bookProgressLabel(book) : 'Open book'}</span>
              </span>
            </>;
            return <li key={book.bookId}>
              {book.canOpen
                ? <button type="button" data-testid="file-book-card-link" onClick={() => open(book)}
                    className="flex w-full items-center gap-3 rounded-lg p-2 text-left hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-app-iris">{body}</button>
                : <div className="flex items-center gap-3 p-2">{body}</div>}
            </li>;
          })}
        </ul>
      </div>, document.body)}
  </>;
}
