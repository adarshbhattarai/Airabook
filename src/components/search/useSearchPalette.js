import { useEffect, useState } from 'react';
import { isShortcut } from '@/lib/shortcuts';

/** The open state of the search palette. Ctrl K (or Cmd K) opens and closes it. */
export const useSearchPalette = () => {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.defaultPrevented || !isShortcut(event, 'k')) return;
      // In the text of a page the editor uses it to add a link.
      if (event.target.closest?.('.bn-editor')) return;
      event.preventDefault();
      // Another dialog is in front, unless it is the palette itself.
      if (!open && document.querySelector('[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]')) return;
      setOpen(!open);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  return [open, setOpen];
};
