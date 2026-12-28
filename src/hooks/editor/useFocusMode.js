import { useEffect, useRef, useState } from 'react';
import { isShortcut } from '@/lib/shortcuts';

// What Escape closes first.
const OPEN_LAYERS = [
  '[role="dialog"]', '[role="alertdialog"]', '[role="menu"]', '[role="listbox"]', '[data-testid="media-preview"]',
  '.bn-suggestion-menu', '.bn-grid-suggestion-menu', '.bn-mt-suggestion-menu',
].join(', ');
const isLayerOpen = () => [...document.querySelectorAll(OPEN_LAYERS)].some((layer) => layer.getClientRects().length > 0);

/**
 * Focus mode: only the page, its bar and a way out stay on screen. The rest is hidden with CSS
 * (`data-focus-mode` in index.css) and stays as it is, so nothing in the editor starts again and
 * everything that was open is there afterwards.
 */
export const useFocusMode = (available) => {
  const [on, setOn] = useState(false);
  const active = on && available;
  const layerWasOpen = useRef(false);
  const textInUse = useRef(null);
  const enterButton = useRef(null);
  const exitButton = useRef(null);

  useEffect(() => { if (!available) setOn(false); }, [available]);

  useEffect(() => {
    if (!active) return undefined;
    document.documentElement.dataset.focusMode = 'on';
    return () => { delete document.documentElement.dataset.focusMode; };
  }, [active]);

  // The button that was used is gone now, so the focus goes to the other one. The cursor in the text stays.
  const wasActive = useRef(active);
  useEffect(() => {
    if (wasActive.current === active) return;
    wasActive.current = active;
    const focused = document.activeElement;
    if (!focused || focused === document.body || focused.getClientRects().length === 0) {
      (active ? exitButton : enterButton).current?.focus();
    }
  }, [active]);

  useEffect(() => {
    if (!available) return undefined;
    // Menus close on the same key press, so look for them before anything handles it.
    const beforeKeyDown = (event) => {
      if (event.key !== 'Escape') return;
      layerWasOpen.current = isLayerOpen();
      textInUse.current = event.target.closest?.('.bn-editor');
    };
    const onKeyDown = (event) => {
      // The text editor marks every Escape as handled, also when it did nothing with it.
      const handled = event.defaultPrevented && !(event.key === 'Escape' && event.target.closest?.('.bn-editor'));
      if (handled) return;
      if (isShortcut(event, '.') && window.matchMedia('(min-width: 768px)').matches && !isLayerOpen()) {
        event.preventDefault();
        setOn((value) => !value);
      } else if (event.key === 'Escape' && active && !layerWasOpen.current && !event.isComposing) {
        setOn(false);
        // The text editor lets go of the cursor on Escape. Here it only leaves focus mode.
        textInUse.current?.focus({ preventScroll: true });
      }
    };
    window.addEventListener('keydown', beforeKeyDown, true);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', beforeKeyDown, true);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [active, available]);

  return { active, available, enter: () => setOn(true), exit: () => setOn(false), enterButton, exitButton };
};
