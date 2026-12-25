import React, { useMemo, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { WorkspaceProfileMenu } from '@/components/workspace/WorkspaceMenu';
import { useAuth } from '@/context/AuthContext';
import { useWorkspace } from '@/context/WorkspaceContext';
import UsageDialog, { formatNumber } from '@/layouts/frame/UsageDialog';
import { getSidebarItems } from '@/layouts/frame/sidebarItems';
import { cn } from '@/lib/utils';

const itemClass = ({ active, collapsed, isMobile }) => cn(
  'sidebar-link flex w-full items-center gap-[9px] rounded-[6px] px-2 text-[14.5px] font-medium transition-colors',
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
  isMobile ? 'h-11' : 'h-[31px]',
  collapsed && 'justify-center px-0',
  active ? 'sidebar-link-active bg-selected text-foreground' : 'text-muted-foreground hover:bg-accent hover:text-foreground',
);
const iconClass = 'h-[17px] w-[17px] shrink-0';

const SidebarNav = ({ onNavigate, collapsed, toggleCollapse, isMobile, mode }) => {
  const isAdmin = mode === 'admin';
  const workspace = useWorkspace();
  const isEnterprise = mode === 'enterprise';
  const canManageWebsiteAgent = isEnterprise && ['OWNER', 'ADMIN'].includes(workspace?.account?.role);
  const pathFor = workspace?.pathFor || ((path) => path);
  const homePath = isAdmin ? '/admin/enterprise-approvals' : isEnterprise ? '/v2/enterprise-home' : '/dashboard';
  const { appUser, billing } = useAuth();
  const { pathname } = useLocation();
  const [usageDialogOpen, setUsageDialogOpen] = useState(false);
  const hasBooks = Array.isArray(appUser?.accessibleBookIds) && appUser.accessibleBookIds.length > 0;

  const { sections, bottom } = useMemo(
    () => getSidebarItems({ isAdmin, isEnterprise, hasBooks, canManageWebsiteAgent }),
    [canManageWebsiteAgent, hasBooks, isAdmin, isEnterprise],
  );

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
        to={pathFor(isEnterprise && name === 'Dashboard' ? homePath : to)}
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
        <div className="sidebar-brand-mark flex h-[26px] w-[26px] shrink-0 items-center justify-center overflow-hidden rounded-control bg-brand text-control font-semibold text-white">
          <img
            src="/brand/airabook-mark.svg"
            alt="Airabook logo"
            className="sidebar-brand-logo h-[18px] w-[18px] object-contain"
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
