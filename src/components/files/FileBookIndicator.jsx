import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { BookOpen, Loader2 } from 'lucide-react';
import { bookProgressLabel } from '@/lib/fileBooks';

const CARD_WIDTH = 256;
const GAP = 8;
const MIN_ROOM = 160;
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
const safeCover = (url) => (typeof url === 'string' && /^https:\/\//i.test(url) ? url : null);

// A small circle beside a file's name when the file became a book. Hover or focus shows a card with the
// book; clicking the circle opens the book. The card is portaled so the table's scrolling never clips it.
export default function FileBookIndicator({ books, fileName }) {
  const navigate = useNavigate();
  const anchor = useRef(null);
  const card = useRef(null);
  const closeTimer = useRef(null);
  const [position, setPosition] = useState(null);
  const openable = books.filter((book) => book.canOpen);
  const running = books.some((book) => book.running);

  useEffect(() => () => window.clearTimeout(closeTimer.current), []);
  useEffect(() => {
    if (!position) return undefined;
    const close = () => setPosition(null);
    // Scrolling the card's own list must not close it.
    const onScroll = (event) => { if (!card.current?.contains(event.target)) close(); };
    const onKey = (event) => {
      if (event.key !== 'Escape') return;
      if (card.current?.contains(document.activeElement)) anchor.current?.focus();
      close();
    };
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', close);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', close);
      window.removeEventListener('keydown', onKey);
    };
  }, [position]);

  if (!books.length) return null;

  const show = () => {
    window.clearTimeout(closeTimer.current);
    const rect = anchor.current?.getBoundingClientRect();
    if (!rect) return;
    const left = Math.max(GAP, Math.min(rect.left + rect.width / 2 - CARD_WIDTH / 2, window.innerWidth - CARD_WIDTH - GAP));
    // Open below the circle, or above it when there is more room there; the card scrolls if it is still too tall.
    const below = window.innerHeight - rect.bottom - GAP * 2;
    const above = rect.top - GAP * 2;
    setPosition(below >= MIN_ROOM || below >= above
      ? { top: rect.bottom + GAP, left, maxHeight: Math.max(below, 0) }
      : { bottom: window.innerHeight - rect.top + GAP, left, maxHeight: above });
  };
  const hideSoon = () => {
    window.clearTimeout(closeTimer.current);
    // The pointer leaving must not close the card while keyboard focus is still on the circle or in the card.
    closeTimer.current = window.setTimeout(() => { if (!within(document.activeElement)) setPosition(null); }, 150);
  };
  const within = (node) => Boolean(node && (anchor.current?.contains(node) || card.current?.contains(node)));
  const onBlur = (event) => { if (!within(event.relatedTarget)) hideSoon(); };
  const cardLinks = () => Array.from(card.current?.querySelectorAll('[data-testid="file-book-card-link"]') || []);
  // The card is portaled to the end of the page, so Tab is routed by hand: circle -> card's books -> what follows the circle.
  const focusAfterAnchor = () => {
    const all = Array.from(document.querySelectorAll(FOCUSABLE)).filter((el) => !card.current?.contains(el));
    const next = all[all.indexOf(anchor.current) + 1];
    setPosition(null);
    if (next) next.focus(); else anchor.current?.blur();
  };
  const onAnchorKey = (event) => {
    const links = cardLinks();
    if (!position || !links.length) return;
    if ((event.key === 'Tab' && !event.shiftKey) || event.key === 'ArrowDown') {
      event.preventDefault();
      links[0].focus();
    }
  };
  const onCardKey = (event) => {
    const links = cardLinks();
    const index = links.indexOf(document.activeElement);
    if (index < 0) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      if (index + step < 0) anchor.current?.focus(); else links[Math.min(index + step, links.length - 1)].focus();
    } else if (event.key === 'Tab') {
      if (event.shiftKey && index === 0) { event.preventDefault(); anchor.current?.focus(); }
      else if (!event.shiftKey && index === links.length - 1) { event.preventDefault(); focusAfterAnchor(); }
    }
  };
  const open = (book) => { setPosition(null); navigate(`/book/${encodeURIComponent(book.bookId)}`); };

  const label = openable.length
    ? `Open book ${openable[0].title}, made from ${fileName}`
    : `${fileName} is becoming a book. ${bookProgressLabel(books.find((book) => book.running))}`;

  return <>
    <button ref={anchor} type="button" data-testid="file-book-indicator" aria-label={label}
      aria-haspopup="true" aria-expanded={Boolean(position)}
      onMouseEnter={show} onMouseLeave={hideSoon} onFocus={show} onBlur={onBlur} onKeyDown={onAnchorKey}
      onClick={() => { if (openable.length) open(openable[0]); }}
      className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-app-iris/10 text-app-iris ring-1 ring-app-iris/20 transition hover:bg-app-iris hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-app-iris">
      {running && !openable.length ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />}
    </button>
    {position && createPortal(
      <div ref={card} role="group" aria-label={`Books made from ${fileName}`} data-testid="file-book-card"
        onMouseEnter={show} onMouseLeave={hideSoon} onFocus={() => window.clearTimeout(closeTimer.current)} onBlur={onBlur} onKeyDown={onCardKey}
        style={{ position: 'fixed', top: position.top, bottom: position.bottom, left: position.left, width: CARD_WIDTH, maxHeight: position.maxHeight }}
        className="z-[60] overflow-y-auto rounded-xl border border-border bg-card p-2 text-foreground shadow-appCard">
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
