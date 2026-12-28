import React from 'react';
import { Menu, X } from 'lucide-react';
import { Button } from '@/components/ui/button';

/** The phone top bar: the button that opens the sidebar, a title, and actions on the right. */
const PhoneHeader = ({ menuLabel, menuOpen, onMenuClick, title, children }) => (
  <header className="relative z-30 flex h-bar shrink-0 items-center gap-1 border-b border-border bg-background px-1.5 text-foreground md:hidden">
    <Button type="button" variant="ghost" size="icon" className="h-11 w-11 shrink-0" aria-label={menuLabel} aria-expanded={menuOpen} onClick={onMenuClick}>
      {menuOpen ? <X className="h-icon-lg w-icon-lg" /> : <Menu className="h-icon-lg w-icon-lg" />}
    </Button>
    <div className="min-w-0 flex-1 truncate text-control font-medium">{title}</div>
    {children}
  </header>
);

export default PhoneHeader;
