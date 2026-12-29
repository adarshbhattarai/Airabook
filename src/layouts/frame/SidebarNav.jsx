import React, { useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { PanelLeftClose, PanelLeftOpen, Search } from 'lucide-react';
import { WorkspaceProfileMenu } from '@/components/workspace/WorkspaceMenu';
import { useAuth } from '@/context/AuthContext';
import UsageDialog, { formatNumber } from '@/layouts/frame/UsageDialog';
import { useSidebarItems } from '@/layouts/frame/useSidebarItems';
import { shortcutLabel } from '@/lib/shortcuts';
import { cn } from '@/lib/utils';

const itemClass = ({ active, collapsed, isMobile }) => cn(
  'sidebar-link flex w-full items-center gap-[9px] rounded-[6px] px-2 text-[14.5px] font-medium transition-colors',
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
  isMobile ? 'h-11' : 'h-row',
  collapsed && 'justify-center px-0',
  active ? 'sidebar-link-active bg-selected text-foreground' : 'text-muted-foreground hover:bg-accent hover:text-foreground',
);
const iconClass = 'h-icon w-icon shrink-0';

const SidebarNav = ({ onNavigate, collapsed, toggleCollapse, isMobile, mode, onSearch }) => {
  const { isAdmin, isEnterprise, workspace, pathFor, homePath, sections, bottom, hrefFor } = useSidebarItems(mode);
  const { billing } = useAuth();
  const { pathname } = useLocation();
  const [usageDialogOpen, setUsageDialogOpen] = useState(false);

  const renderItem = ({ name, icon: Icon, to, testId, action }) => {
    if (action === 'usage') {
      return (
        <button
          key={name}
          type="button"
          onClick={() => setUsageDialogOpen(true)}
          className={itemClass({ collapsed, isMobile })}
          title={collapsed ? name : ''}
        >
          <Icon className={iconClass} />
          {!collapsed && (
            <>
              <span className="truncate">{name}</span>
              <span className="ml-auto shrink-0 text-tiny font-normal">{formatNumber(billing?.creditBalance)} cr</span>
            </>
          )}
        </button>
      );
    }
    return (
      <NavLink
        key={name}
        to={hrefFor({ name, to })}
        end={isAdmin || name === 'Dashboard'}
        aria-label={name}
        data-testid={testId}
        className={({ isActive }) => itemClass({
          active: isActive || (to === '/books' && pathname.startsWith('/book/')), collapsed, isMobile,
        })}
        onClick={onNavigate}
        title={collapsed ? name : ''}
      >
        <Icon className={iconClass} />
        {!collapsed && <span className="truncate">{name}</span>}
      </NavLink>
    );
  };

  return (
    <div className="flex h-full flex-col px-2 py-2.5">
      <Link
        to={pathFor(homePath)}
        onClick={onNavigate}
        aria-label={isAdmin ? 'Airabook Admin home' : isEnterprise ? 'Airabook Enterprise home' : 'Airabook Personal home'}
        className={cn('mb-2.5 flex h-9 shrink-0 items-center gap-[9px] rounded-[6px] px-2', collapsed && 'justify-center px-0')}
      >
        <div className="flex h-logo w-logo shrink-0 items-center justify-center overflow-hidden rounded-control bg-brand text-control font-semibold text-white">
          <img
            src="/brand/airabook-mark.svg"
            alt="Airabook logo"
            className="sidebar-brand-logo h-4 w-4 object-contain"
            onError={(e) => {
              e.currentTarget.style.display = 'none';
              const fallback = e.currentTarget.nextElementSibling;
              if (fallback) fallback.classList.remove('hidden');
            }}
          />
          <span className="sidebar-brand-fallback hidden">A</span>
        </div>
        {!collapsed && (
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-body font-semibold leading-[18px] text-foreground">Airabook</span>
            <span className="truncate text-tiny leading-4 text-muted-foreground" title={workspace?.account?.name}>{isAdmin ? 'System Admin' : isEnterprise ? workspace?.account?.name || 'Enterprise workspace' : 'Personal workspace'}</span>
          </div>
        )}
      </Link>

      {onSearch && (
        <button
          type="button"
          aria-label="Search"
          aria-haspopup="dialog"
          data-testid="sidebar-search"
          title={collapsed ? `Search (${shortcutLabel('K')})` : ''}
          onClick={onSearch}
          className={cn(itemClass({ collapsed, isMobile }), 'mb-2 shrink-0 border border-border bg-card')}
        >
          <Search aria-hidden="true" className={iconClass} />
          {!collapsed && <span className="truncate">Search</span>}
          {!collapsed && !isMobile && <kbd aria-hidden="true" className="ml-auto shrink-0 rounded border border-border px-1.5 font-sans text-tiny font-normal leading-[18px]">{shortcutLabel('K')}</kbd>}
        </button>
      )}

      <nav aria-label={isAdmin ? 'Platform administration' : isEnterprise ? 'Enterprise navigation' : 'Personal navigation'} className="flex min-h-0 flex-1 flex-col">
        <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden scrollbar-hide">
          {sections.map(({ id, label, items }) => (
            <div key={id} className="space-y-0.5">
              {label && (collapsed
                ? <div className="mx-2 my-2 border-t border-border" />
                : <div className="px-2 pb-1 pt-4 text-tiny font-medium text-muted-foreground">{label}</div>)}
              {items.map(renderItem)}
            </div>
          ))}
        </div>
        {bottom.length > 0 && <div className="shrink-0 space-y-0.5 pt-2">{bottom.map(renderItem)}</div>}
      </nav>

      {!isMobile && (
        <button
          type="button"
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          onClick={toggleCollapse}
          className={cn(itemClass({ collapsed, isMobile }), 'mt-0.5 shrink-0')}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <PanelLeftOpen className={iconClass} /> : <PanelLeftClose className={iconClass} />}
          {!collapsed && <span>Collapse</span>}
        </button>
      )}

      {/* On phones the profile menu stays in the header. */}
      {!isMobile && (
        <div className="mt-2 shrink-0 border-t border-border pt-2">
          <WorkspaceProfileMenu mode={mode} placement="sidebar" collapsed={collapsed} />
        </div>
      )}

      <UsageDialog open={usageDialogOpen} onOpenChange={setUsageDialogOpen} />
    </div>
  );
};

export default SidebarNav;
