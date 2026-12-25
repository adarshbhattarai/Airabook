import React, { createContext, useContext, useId, useState } from 'react';
import { cn } from '@/lib/utils';

const TabsContext = createContext(null);

const useTabs = () => {
  const context = useContext(TabsContext);
  if (!context) throw new Error('Tabs parts must be used inside <Tabs>');
  return context;
};

// Pass value + onValueChange to control it, or defaultValue to let it keep its own state.
export const Tabs = ({ value, defaultValue, onValueChange, children, ...props }) => {
  const id = useId();
  const [ownValue, setOwnValue] = useState(defaultValue);
  const selected = value === undefined ? ownValue : value;
  const select = (next) => {
    if (next === selected) return;
    if (value === undefined) setOwnValue(next);
    onValueChange?.(next);
  };
  return (
    <TabsContext.Provider value={{ id, selected, select }}>
      <div {...props}>{children}</div>
    </TabsContext.Provider>
  );
};

// Left/Right, Home and End move between tabs and open them.
export const TabsList = React.forwardRef(({ className, onKeyDown, ...props }, ref) => {
  const handleKeyDown = (event) => {
    onKeyDown?.(event);
    if (event.defaultPrevented) return;
    const tabs = [...event.currentTarget.querySelectorAll('[role="tab"]:not(:disabled)')];
    const current = tabs.indexOf(event.target.closest('[role="tab"]'));
    if (current < 0) return;
    const target = {
      ArrowRight: (current + 1) % tabs.length,
      ArrowLeft: (current - 1 + tabs.length) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    tabs[target].focus();
    tabs[target].click();
  };
  return (
    <div
      ref={ref}
      role="tablist"
      onKeyDown={handleKeyDown}
      className={cn('flex items-center gap-5 border-b border-border', className)}
      {...props}
    />
  );
});
TabsList.displayName = 'TabsList';

export const TabsTrigger = React.forwardRef(({ className, value, onClick, ...props }, ref) => {
  const { id, selected, select } = useTabs();
  const active = selected === value;
  return (
    <button
      ref={ref}
      type="button"
      role="tab"
      id={`${id}-tab-${value}`}
      aria-controls={`${id}-panel-${value}`}
      aria-selected={active}
      tabIndex={active ? 0 : -1}
      onClick={(event) => {
        onClick?.(event);
        if (!event.defaultPrevented) select(value);
      }}
      className={cn(
        '-mb-px inline-flex items-center gap-1.5 border-b-2 border-transparent py-2 text-control font-medium text-muted-foreground',
        'transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        'disabled:pointer-events-none disabled:opacity-50',
        active && 'border-primary text-foreground',
        className,
      )}
      {...props}
    />
  );
});
TabsTrigger.displayName = 'TabsTrigger';

export const TabsContent = React.forwardRef(({ className, value, ...props }, ref) => {
  const { id, selected } = useTabs();
  return (
    <div
      ref={ref}
      role="tabpanel"
      id={`${id}-panel-${value}`}
      aria-labelledby={`${id}-tab-${value}`}
      hidden={selected !== value}
      tabIndex={0}
      className={cn('pt-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', className)}
      {...props}
    />
  );
});
TabsContent.displayName = 'TabsContent';
