import React from 'react';
import { MessageSquare, Mic } from 'lucide-react';
import { cn } from '@/lib/utils';

const DASHBOARD_MODES = [
  { id: 'chat', icon: MessageSquare, name: 'Chat', label: 'Chat view' },
  { id: 'talk', icon: Mic, name: 'Talk', label: 'Talk view' },
];

const DashboardModeSwitch = ({ mode = 'chat', onModeChange, lockedModes = {} }) => (
  <div className="flex items-center gap-0.5 rounded-control bg-muted p-0.5" role="tablist" aria-label="Dashboard view mode">
    {DASHBOARD_MODES.map(({ id, icon: Icon, name, label }) => {
      const isActive = mode === id;
      const lockedReason = lockedModes?.[id] || '';
      return (
        <span key={id} className="inline-flex" title={lockedReason || label}>
          <button
            type="button"
            role="tab"
            aria-selected={isActive}
            aria-label={lockedReason || label}
            aria-disabled={Boolean(lockedReason)}
            disabled={Boolean(lockedReason)}
            onClick={() => onModeChange?.(id)}
            className={cn(
              'inline-flex h-control-sm items-center gap-1.5 rounded-[6px] px-2.5 text-small font-medium text-muted-foreground transition-colors max-md:h-10 max-md:px-3.5',
              'hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50',
              isActive && 'bg-background text-foreground shadow-sm',
            )}
          >
            <Icon aria-hidden="true" className="h-3.5 w-3.5" />
            {name}
          </button>
        </span>
      );
    })}
  </div>
);

export default DashboardModeSwitch;
