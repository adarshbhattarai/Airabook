import React, { useEffect, useRef, useState } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { Command } from 'cmdk';
import { Search, X } from 'lucide-react';
import BookCover from '@/components/books/BookCover';
import { usePaletteItems } from '@/components/search/usePaletteItems';
import { Button } from '@/components/ui/button';
import { Dialog, DialogOverlay, DialogPortal, DialogTitle } from '@/components/ui/dialog';
import UsageDialog from '@/layouts/frame/UsageDialog';

const noteClass = 'px-3 py-2.5 text-control text-muted-foreground';
const keyClass = 'rounded-[4px] border border-border px-1.5 font-sans leading-5';

const PaletteItem = ({ item, onPick }) => (
  <Command.Item
    value={item.id}
    onSelect={() => onPick(item)}
    data-testid={`search-palette-${item.id}`}
    className="flex min-h-[40px] cursor-pointer items-center gap-3 rounded-[6px] px-2.5 text-body text-foreground data-[selected=true]:bg-selected max-sm:min-h-[44px]"
  >
    <span className="flex w-6 shrink-0 justify-center text-muted-foreground">
      {item.book ? <BookCover small book={item.book} className="w-[21px]" /> : <item.icon aria-hidden="true" className="h-icon w-icon" />}
    </span>
    <span className={item.detail ? 'max-w-[60%] shrink-0 truncate' : 'min-w-0 truncate'}>{item.label}</span>
    {item.detail && <span className="min-w-0 truncate text-small text-muted-foreground">{item.detail}</span>}
  </Command.Item>
);

/** Search and quick actions from anywhere in the app. Open it with Ctrl K, or a Search button. */
const SearchPalette = ({ mode, open, onOpenChange }) => {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState('');
  const [usageOpen, setUsageOpen] = useState(false);
  const returnFocus = useRef(null);
  const { groups, pending, failed, retry } = usePaletteItems({ mode, open, query, onUsage: () => setUsageOpen(true) });
  const itemIds = groups.flatMap((group) => group.items.map((item) => item.id));
  const listed = itemIds.join(' ');

  // The first item is ready for Enter each time the list changes.
  useEffect(() => { setSelected(itemIds[0] || ''); }, [listed]);
  useEffect(() => { if (open) setQuery(''); }, [open]);

  const pick = (item) => {
    returnFocus.current = null;
    onOpenChange(false);
    item.run();
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogPortal>
          <DialogOverlay className="motion-reduce:!animate-none" />
          <DialogPrimitive.Content
            aria-describedby={undefined}
            data-testid="search-palette"
            onOpenAutoFocus={() => { returnFocus.current = document.activeElement; }}
            // Back to where the person was, unless they picked something.
            onCloseAutoFocus={(event) => { event.preventDefault(); returnFocus.current?.focus?.({ preventScroll: true }); }}
            className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-popover text-popover-foreground outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:!animate-none sm:inset-x-4 sm:bottom-auto sm:top-[14vh] sm:mx-auto sm:max-h-[66vh] sm:max-w-[620px] sm:rounded-dialog sm:border sm:border-border sm:shadow-appFloating"
          >
            <DialogTitle className="sr-only">Search</DialogTitle>
            <Command shouldFilter={false} vimBindings={false} loop value={selected} onValueChange={setSelected} label="Search" className="flex min-h-0 flex-1 flex-col">
              <div className="flex shrink-0 items-center gap-3 border-b border-border px-4 text-muted-foreground max-sm:pr-1.5">
                <Search aria-hidden="true" className="h-icon w-icon shrink-0" />
                <Command.Input
                  value={query}
                  onValueChange={setQuery}
                  placeholder={mode === 'admin' ? 'Go to a page or change the theme' : 'Search or go to a page'}
                  data-testid="search-palette-input"
                  className="h-[52px] min-w-0 flex-1 border-0 bg-transparent text-[16px] text-foreground !outline-none placeholder:text-muted-foreground"
                />
                <Button type="button" variant="ghost" size="icon" className="h-11 w-11 shrink-0 sm:hidden" aria-label="Close search" onClick={() => onOpenChange(false)}>
                  <X aria-hidden="true" className="h-icon w-icon" />
                </Button>
              </div>
              <Command.List className="min-h-0 flex-1 overflow-y-auto p-1.5">
                {groups.map(({ heading, items }) => (
                  <Command.Group
                    key={heading}
                    heading={heading}
                    className="[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:pt-2.5 [&_[cmdk-group-heading]]:text-tiny [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted-foreground"
                  >
                    {items.map((item) => <PaletteItem key={item.id} item={item} onPick={pick} />)}
                  </Command.Group>
                ))}
              </Command.List>
              <div role="status" data-testid="search-palette-status" className="shrink-0">
                {pending ? <p className={noteClass}>Searching…</p>
                  : failed ? (
                    <p className={`${noteClass} flex items-center justify-between gap-3 text-destructive`}>
                      Your books couldn’t be searched.
                      <Button type="button" variant="outline" size="sm" onClick={retry}>Try again</Button>
                    </p>
                  ) : query.trim() && groups.length === 0 ? <p className={noteClass}>No results for “{query.trim()}”.</p> : null}
              </div>
              <div aria-hidden="true" className="flex shrink-0 items-center gap-1.5 border-t border-border px-4 py-2 text-tiny text-muted-foreground max-sm:hidden">
                <kbd className={keyClass}>↑</kbd><kbd className={keyClass}>↓</kbd><span className="mr-2.5">to move</span>
                <kbd className={keyClass}>Enter</kbd><span className="mr-2.5">to open</span>
                <kbd className={keyClass}>Esc</kbd><span>to close</span>
              </div>
            </Command>
          </DialogPrimitive.Content>
        </DialogPortal>
      </Dialog>
      <UsageDialog open={usageOpen} onOpenChange={setUsageOpen} />
    </>
  );
};

export default SearchPalette;
