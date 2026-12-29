import { useCallback, useRef, useState } from 'react';

const STEP = 24;
const between = (width, min, max) => Math.round(Math.max(min, Math.min(width, max)));

/**
 * The width of a panel that is dragged by its edge, kept in this browser under `storageKey`. `panelRef` goes
 * on the panel and `handleProps` on the edge.
 * - `sizes`: `{ min, start, max }`; `start` is used until the person picks a width, and after a double click
 * - `edge`: the side of the panel the edge is on, 'left' or 'right'
 * - `getMax(panel)`: the widest it may be right now, when the space beside it needs room
 * - `collapse`: `{ below, collapsed, set }` closes the panel when it is dragged narrower than `below`
 */
export const useDragWidth = ({ storageKey, sizes, edge, getMax, collapse }) => {
  const { min, start, max } = sizes;
  const panelRef = useRef(null);
  const drag = useRef(null);
  const [picked, setPicked] = useState(() => {
    try {
      const saved = Number(localStorage.getItem(storageKey));
      return saved > 0 ? between(saved, min, max) : null;
    } catch {
      return null;
    }
  });
  const width = picked ?? start;
  const [resizing, setResizing] = useState(false);
  const outward = edge === 'left' ? -1 : 1;
  const collapsed = !!collapse?.collapsed;

  const fit = useCallback((next) => {
    const room = panelRef.current && getMax ? getMax(panelRef.current) : max;
    return between(next, min, Math.min(max, room));
  }, [getMax, max, min]);
  const resize = (next) => {
    const value = fit(next);
    setPicked(value);
    return value;
  };
  const save = (value) => {
    try {
      if (value === null) localStorage.removeItem(storageKey);
      else localStorage.setItem(storageKey, String(value));
    } catch {
      // Without storage the width lasts until the page is left.
    }
  };
  // Not measured, because the panel may still be moving to its new width.
  const currentWidth = () => (collapsed ? panelRef.current?.offsetWidth || 0 : fit(width));

  const stop = (event) => {
    if (!drag.current) return;
    const { moved, value, before } = drag.current;
    drag.current = null;
    setResizing(false);
    // The focus line is for the keyboard, so a drag does not leave it behind.
    if (moved) event.currentTarget.blur();
    // Closed by the drag: it opens again at the width it had.
    if (value === null) setPicked(before);
    else if (moved) save(value);
  };

  const dragTo = (next) => {
    if (collapse && next < collapse.below) {
      if (!collapsed) collapse.set(true);
      drag.current.value = null;
      return;
    }
    if (collapsed) collapse.set(false);
    drag.current.value = resize(next);
  };

  const handleProps = {
    onPointerDown: (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      event.currentTarget.focus({ preventScroll: true });
      // Keeps the drag going over a frame, which would take the pointer otherwise.
      event.currentTarget.setPointerCapture(event.pointerId);
      drag.current = { x: event.clientX, from: currentWidth(), value: collapsed ? null : width, before: picked, moved: false };
      setResizing(true);
    },
    onPointerMove: (event) => {
      if (!drag.current || (!drag.current.moved && event.clientX === drag.current.x)) return;
      drag.current.moved = true;
      dragTo(drag.current.from + (event.clientX - drag.current.x) * outward);
    },
    onPointerUp: stop,
    onPointerCancel: stop,
    onLostPointerCapture: stop,
    onDoubleClick: () => {
      if (collapsed) collapse.set(false);
      setPicked(null);
      save(null);
    },
    onKeyDown: (event) => {
      const wider = edge === 'left' ? 'ArrowLeft' : 'ArrowRight';
      const narrower = edge === 'left' ? 'ArrowRight' : 'ArrowLeft';
      if (![wider, narrower, 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      if (collapsed) {
        if (event.key === wider || event.key === 'End') collapse.set(false);
        return;
      }
      if (collapse && event.key === narrower && currentWidth() <= min) {
        collapse.set(true);
        return;
      }
      save(resize({ [wider]: currentWidth() + STEP, [narrower]: currentWidth() - STEP, Home: min, End: max }[event.key]));
    },
  };

  return { panelRef, width, resizing, handleProps };
};
