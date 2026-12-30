import React from 'react';
import { MessageSquare, Mic } from 'lucide-react';
import { cn } from '@/lib/utils';

const DASHBOARD_MODES = [
  { id: 'chat', icon: MessageSquare, label: 'Chat view' },
  { id: 'talk', icon: Mic, label: 'Talk view' },
];

/** Two round buttons in a pill. They show icons only, so each has its name as a label and a tooltip. The look is in index.css. */
const DashboardModeSwitch = ({ mode = 'chat', onModeChange, lockedModes = {}, label: groupLabel = 'Dashboard view mode' }) => (
  <div className="dashboard-mode-switch" role="tablist" aria-label={groupLabel}>
    {DASHBOARD_MODES.map(({ id, icon: Icon, label }) => {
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
              'dashboard-mode-btn transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              isActive && 'dashboard-mode-btn-active',
              lockedReason && 'dashboard-mode-btn-disabled',
            )}
          >
            <Icon aria-hidden="true" className="h-4 w-4" />
          </button>
        </span>
      );
    })}
  </div>
);

export default DashboardModeSwitch;
