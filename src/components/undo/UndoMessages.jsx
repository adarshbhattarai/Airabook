import React, { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';

const UNDO_MS = 7000;

/** One deleted item. Its time stands still while `paused`. */
const UndoMessage = ({ item, paused, onUndo, onTimeUp }) => {
  const remaining = useRef(UNDO_MS);
  const timeUp = useRef(onTimeUp);
  timeUp.current = onTimeUp;

  useEffect(() => {
    if (paused) return undefined;
    const startedAt = Date.now();
    const timeout = setTimeout(() => timeUp.current(item.bookId), remaining.current);
    return () => {
      clearTimeout(timeout);
      remaining.current = Math.max(0, remaining.current - (Date.now() - startedAt));
    };
  }, [paused, item.bookId]);

  return (
    <div
      data-testid={`undo-message-${item.bookId}`}
      className="pointer-events-auto flex w-full items-center gap-2 rounded-card border border-border bg-popover py-1.5 pl-4 pr-1.5 text-control font-medium text-popover-foreground shadow-appFloating animate-in fade-in-0 slide-in-from-bottom-2 motion-reduce:animate-none"
    >
      <span className="min-w-0 flex-1 truncate">“{item.title}” deleted</span>
      <Button type="button" variant="ghost" size="sm" className="shrink-0 underline underline-offset-4" aria-label={`Undo deleting ${item.title}`} data-testid={`undo-${item.bookId}`} onClick={() => onUndo(item.bookId)}>
        Undo
      </Button>
    </div>
  );
};

/** The messages at the bottom of the screen. Pointing at them or moving the focus there stops their time. */
const UndoMessages = ({ items, onUndo, onTimeUp }) => {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const listRef = useRef(null);
  const hadFocus = useRef(false);
  hadFocus.current = focused;
  const empty = items.length === 0;

  // A message removed under the pointer or the focus sends no leave or blur event. Its focus moves to the
  // list, which stops no time, and from there Tab goes to the next message.
  useEffect(() => {
    if (empty) setHovered(false);
    if (hadFocus.current && !listRef.current.contains(document.activeElement)) listRef.current.focus({ preventScroll: true });
  }, [empty, items]);

  return (
    <div
      ref={listRef}
      tabIndex={-1}
      role="status"
      data-testid="undo-messages"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={(event) => setFocused(event.target !== event.currentTarget)}
      onBlur={(event) => setFocused(event.currentTarget.contains(event.relatedTarget))}
      className="pointer-events-none fixed inset-x-4 bottom-6 z-[90] mx-auto flex max-w-[400px] flex-col gap-2 focus:outline-none"
    >
      {items.map((item) => (
        <UndoMessage key={item.bookId} item={item} paused={hovered || focused} onUndo={onUndo} onTimeUp={onTimeUp} />
      ))}
    </div>
  );
};

export default UndoMessages;
