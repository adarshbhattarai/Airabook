import { useCallback, useRef, useState } from 'react';

const STORAGE_KEY = 'airabook-chatbot-preview-width';
export const PREVIEW_WIDTH = { min: 320, start: 432, max: 760 };
const SETTINGS_MIN = 420;
const STEP = 24;

const clamp = (width, max = PREVIEW_WIDTH.max) => Math.round(Math.max(PREVIEW_WIDTH.min, Math.min(width, max)));

const savedWidth = () => {
  try {
    const saved = Number(localStorage.getItem(STORAGE_KEY));
    return saved ? clamp(saved) : PREVIEW_WIDTH.start;
  } catch {
    return PREVIEW_WIDTH.start;
  }
};

/**
 * The width of the chatbot preview beside the settings, kept in this browser. `panelRef` goes on the preview
 * and `handleProps` on the line that is dragged: left makes the preview wider, right makes it smaller.
 */
export const usePreviewWidth = () => {
  const panelRef = useRef(null);
  const drag = useRef(null);
  const [width, setWidth] = useState(savedWidth);
  const [resizing, setResizing] = useState(false);

  // The settings always keep enough room to be used.
  const resize = useCallback((next) => {
    const room = panelRef.current?.parentElement?.clientWidth;
    const value = clamp(next, room ? Math.min(PREVIEW_WIDTH.max, room * 0.6, room - SETTINGS_MIN) : undefined);
    setWidth(value);
    return value;
  }, []);
  const save = (value) => {
    try {
      localStorage.setItem(STORAGE_KEY, String(value));
    } catch {
      // Without storage the width lasts until the page is left.
    }
  };
  const currentWidth = () => panelRef.current?.offsetWidth || width;

  const stop = () => {
    if (!drag.current) return;
    save(drag.current.width);
    drag.current = null;
    setResizing(false);
  };

  const handleProps = {
    onPointerDown: (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      event.currentTarget.focus({ preventScroll: true });
      // Keeps the drag going over the chat frame, which would take the pointer otherwise.
      event.currentTarget.setPointerCapture(event.pointerId);
      drag.current = { x: event.clientX, from: currentWidth(), width: currentWidth() };
      setResizing(true);
    },
    onPointerMove: (event) => {
      if (drag.current) drag.current.width = resize(drag.current.from + drag.current.x - event.clientX);
    },
    onPointerUp: stop,
    onPointerCancel: stop,
    onLostPointerCapture: stop,
    onDoubleClick: () => save(resize(PREVIEW_WIDTH.start)),
    onKeyDown: (event) => {
      const next = {
        ArrowLeft: currentWidth() + STEP, ArrowRight: currentWidth() - STEP, Home: PREVIEW_WIDTH.min, End: PREVIEW_WIDTH.max,
      }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      save(resize(next));
    },
  };

  return { panelRef, width, resizing, handleProps };
};
