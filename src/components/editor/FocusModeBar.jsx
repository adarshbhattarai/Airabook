import React from 'react';
import { Minimize2 } from 'lucide-react';
import { Button } from '@/components/ui/button';

// Pressing a button with the mouse must not take the cursor out of the text.
export const keepCursor = (event) => event.preventDefault();

/** The only thing above the page in focus mode: the way out. */
const FocusModeBar = ({ title, focusMode }) => (
  <div data-testid="focus-mode-bar" className="flex h-11 shrink-0 items-center gap-3 px-3">
    <span className="min-w-0 flex-1 truncate px-1 text-small text-muted-foreground">{title}</span>
    <Button ref={focusMode.exitButton} type="button" variant="ghost" size="sm" className="gap-1.5" data-testid="focus-mode-exit" title="Exit focus mode (Esc)" onMouseDown={keepCursor} onClick={focusMode.exit}>
      <Minimize2 aria-hidden="true" className="h-3.5 w-3.5" />
      Exit focus mode
    </Button>
  </div>
);

export default FocusModeBar;
