import React, { createContext, useContext, useId, useState } from 'react';
import { cn } from '@/lib/utils';

// variant 'underline' (default) sits on a line; 'pill' fills the selected tab.
const TabsContext = createContext(null);

const useTabs = () => {
  const context = useContext(TabsContext);
  if (!context) throw new Error('Tabs parts must be used inside <Tabs>');
  return context;
};

// Pass value + onValueChange to control it, or defaultValue to let it keep its own state.
export const Tabs = ({ variant = 'underline', value, defaultValue, onValueChange, children, ...props }) => {
  const id = useId();
  const [ownValue, setOwnValue] = useState(defaultValue);
  const selected = value === undefined ? ownValue : value;
  const select = (next) => {
    if (next === selected) return;
    if (value === undefined) setOwnValue(next);
    onValueChange?.(next);
  };
  return (
    <TabsContext.Provider value={{ id, selected, select, variant }}>
      <div {...props}>{children}</div>
    </TabsContext.Provider>
  );
};

// Left/Right, Home and End move between tabs and open them.
/** The filled tab look, also used by filter buttons that act like tabs. */
export const pillTabClass = (active) => cn(
  'inline-flex h-[31px] items-center gap-1.5 whitespace-nowrap rounded-control px-2.5 text-control font-medium text-muted-foreground',
  'transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
  active && 'bg-selected text-foreground hover:bg-selected',
);

export const TabsList = React.forwardRef(({ className, onKeyDown, ...props }, ref) => {
  const { variant } = useTabs();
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
      className={cn('flex items-center', variant === 'pill' ? 'flex-wrap gap-1' : 'gap-5 border-b border-border', className)}
      {...props}
    />
  );
});
TabsList.displayName = 'TabsList';

// `count` is an optional muted number after the label.
export const TabsTrigger = React.forwardRef(({ className, value, count, onClick, children, ...props }, ref) => {
  const { id, selected, select, variant } = useTabs();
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
        variant === 'pill' ? pillTabClass(active)
          : '-mb-px inline-flex items-center gap-1.5 whitespace-nowrap border-b-2 border-transparent py-2 text-control font-medium text-muted-foreground',
        'transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        'disabled:pointer-events-none disabled:opacity-50',
        active && variant !== 'pill' && 'border-primary text-foreground',
        className,
      )}
      {...props}
    >
      {children}
      {count !== undefined && count !== null && <span className="font-normal text-muted-foreground">{count}</span>}
    </button>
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
