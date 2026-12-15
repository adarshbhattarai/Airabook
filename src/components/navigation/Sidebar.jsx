import React, { useMemo, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { useWorkspace } from '@/context/WorkspaceContext';
import { httpsCallable } from 'firebase/functions';
import { functions } from '@/lib/firebase';
import { WorkspaceSwitcher } from '@/components/workspace/WorkspaceMenu';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  LayoutDashboard,
  BookOpen,
  Clapperboard,
  Image as ImageIcon,
  Files,
  Heart,
  PanelLeftClose,
  PanelLeftOpen,
  BarChart3,
  Building2,
  Loader2,
  Users,
  ShieldCheck,
  Library,
  Bot,
} from 'lucide-react';

const baseSections = [
  {
    label: 'Main',
    items: [
      { name: 'Dashboard', icon: LayoutDashboard, to: '/dashboard' },
      { name: 'Books', icon: BookOpen, to: '/books' },
      { name: 'Asset Registry', icon: ImageIcon, to: '/media' },
      { name: 'My files', icon: Files, to: '/files' },
    ],
  },
  {
    label: 'Upgrade',
    items: [
      { name: 'Upgrade', icon: Heart, to: '/billing' },
    ],
  },
  {
    label: 'Workspace access',
    items: [
      { name: 'Invitations & requests', icon: Building2, to: '/v2/workspaces' },
    ],
  },
];

const adminSections = [
  {
    label: 'Administration',
    items: [
      { name: 'Enterprise requests', icon: Building2, to: '/admin/enterprise-approvals' },
      { name: 'Users & resources', icon: Users, to: '/admin' },
    ],
  },
];

const SidebarContent = ({ onNavigate, collapsed, toggleCollapse, isMobile, mode }) => {
  const isAdmin = mode === 'admin';
  const workspace = useWorkspace();
  const isEnterprise = mode === 'enterprise';
  const canManageWebsiteAgent = isEnterprise && ['OWNER', 'ADMIN'].includes(workspace?.account?.role);
  const pathFor = workspace?.pathFor || ((path) => path);
  const homePath = isAdmin ? '/admin/enterprise-approvals' : isEnterprise ? '/v2/enterprise-home' : '/dashboard';
  const { user, appUser, billing } = useAuth();
  const { pathname } = useLocation();
  const [usageDialogOpen, setUsageDialogOpen] = useState(false);
  const [usageLoading, setUsageLoading] = useState(false);
  const [usageSummary, setUsageSummary] = useState(null);
  const [usageError, setUsageError] = useState('');

  const hasBooks = useMemo(
    () => Array.isArray(appUser?.accessibleBookIds) && appUser.accessibleBookIds.length > 0,
    [appUser?.accessibleBookIds]
  );

  const displaySections = useMemo(() => {
    const sections = (isAdmin ? adminSections : baseSections).map((section) => ({
      ...section,
      items: [...section.items],
    }));

    if (!isAdmin && hasBooks) {
      sections[0].items.splice(2, 0, { name: 'Movies', icon: Clapperboard, to: '/movies', testId: 'movies-sidebar-link' });
    }

    if (isEnterprise) sections.push({
      label: 'Enterprise',
      items: [
        ...(canManageWebsiteAgent ? [{ name: 'Chatbots', icon: Bot, to: '/v2/enterprise-home/our-agent', testId: 'our-agent-sidebar-link' }] : []),
        { name: 'Knowledge Base', icon: Library, to: '/v2/enterprise-home/knowledge-base' },
        { name: 'Administration', icon: ShieldCheck, to: '/v2/enterprise-home/administration' },
      ],
    });

    return sections;
  }, [canManageWebsiteAgent, hasBooks, isAdmin, isEnterprise]);

  const openUsageDialog = async () => {
    setUsageDialogOpen(true);
    setUsageLoading(true);
    setUsageError('');

    try {
      const callable = httpsCallable(functions, 'getUsageSummary');
      const response = await callable();
      setUsageSummary(response?.data || null);
    } catch (error) {
      setUsageError(error?.message || 'Unable to load usage summary.');
    } finally {
      setUsageLoading(false);
    }
  };

  const formatNumber = (value) => Number(value || 0).toLocaleString();
  const formatMinutes = (seconds) => (Number(seconds || 0) / 60).toFixed(1);

  return (
    <div className="flex flex-col h-full">
      <Link
        to={pathFor(homePath)}
        onClick={onNavigate}
        aria-label={isAdmin ? 'Airabook Admin home' : isEnterprise ? 'Airabook Enterprise home' : 'Airabook Personal home'}
        className={`flex items-center gap-2 px-4 pt-4 pb-6 ${collapsed ? 'justify-center px-0' : ''}`}
      >
        <div className="sidebar-brand-mark h-9 w-9 min-w-[36px] rounded-2xl bg-app-iris text-white flex items-center justify-center text-lg font-semibold shadow-appCard overflow-hidden">
          <img
            src="/brand/airabook-mark.svg"
            alt="Airabook logo"
            className="sidebar-brand-logo h-6 w-6 object-contain"
            onError={(e) => {
              e.currentTarget.style.display = 'none';
              const fallback = e.currentTarget.nextElementSibling;
              if (fallback) fallback.classList.remove('hidden');
            }}
          />
          <span className="sidebar-brand-fallback hidden">A</span>
        </div>
        {!collapsed && (
          <div className="flex flex-col overflow-hidden">
            <span className="text-sm font-semibold text-app-gray-900 truncate">Airabook</span>
            <span className="text-xs text-app-gray-600 truncate" title={workspace?.account?.name}>{isAdmin ? 'System Admin' : isEnterprise ? workspace?.account?.name || 'Enterprise workspace' : 'Personal workspace'}</span>
          </div>
        )}
      </Link>

      <nav aria-label={isAdmin ? 'Platform administration' : isEnterprise ? 'Enterprise navigation' : 'Personal navigation'} className="flex-1 px-3 space-y-6 overflow-y-auto overflow-x-hidden scrollbar-hide">
        {displaySections.map((section) => (
          <div key={section.label}>
            {!collapsed && (
              <div className="px-2 mb-2 text-[11px] font-semibold text-app-gray-600 uppercase tracking-wide truncate">
                {section.label}
              </div>
            )}
            <div className="space-y-1">
              {section.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.name}
                    to={pathFor(isEnterprise && item.name === 'Dashboard' ? homePath : item.to)}
                    end={isAdmin || item.name === 'Dashboard'}
                    aria-label={item.name}
                    data-testid={item.testId}
                    className={({ isActive }) => {
                      const isBookDetailRoute = item.to === '/books' && pathname.startsWith('/book/');
                      const isActiveRoute = isActive || isBookDetailRoute;

                      return [
                        'flex items-center gap-3 px-3 py-2 text-sm rounded-xl border-l-4 transition-colors',
                        collapsed ? 'justify-center px-0' : '',
                        isActiveRoute
                          ? 'bg-app-iris/10 border-app-iris text-app-iris font-medium'
                          : 'border-transparent text-app-gray-600 hover:bg-app-gray-50 hover:text-app-gray-900',
                      ].join(' ');
                    }}
                    onClick={onNavigate}
                    title={collapsed ? item.name : ''}
                  >
                    <Icon className="h-4 w-4 min-w-[16px]" />
                    {!collapsed && <span className="truncate">{item.name}</span>}
                  </NavLink>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Footer / User / Toggle */}
      <div className="p-3 border-t border-app-gray-300 space-y-2">
        <WorkspaceSwitcher mode={mode} account={workspace?.account} onSelected={onNavigate}>
          <button type="button" aria-label="Switch workspace" title={collapsed ? 'Switch workspace' : ''}
            className={`flex w-full items-center gap-3 px-3 py-2 text-sm text-app-gray-600 hover:bg-app-gray-50 rounded-xl transition-colors ${collapsed ? 'justify-center' : ''}`}>
            <Building2 className="h-4 w-4 min-w-[16px]" />{!collapsed && <span>Switch workspace</span>}
          </button>
        </WorkspaceSwitcher>
        {!isAdmin && <button
          type="button"
          onClick={openUsageDialog}
          className={`flex items-center gap-3 px-3 py-2 text-sm text-app-gray-600 hover:bg-app-gray-50 rounded-xl w-full transition-colors ${collapsed ? 'justify-center' : ''}`}
          title={collapsed ? 'Usage' : ''}
        >
          <BarChart3 className="h-4 w-4 min-w-[16px]" />
          {!collapsed && (
            <div className="flex min-w-0 flex-1 items-center justify-between gap-3">
              <span className="truncate">Usage</span>
              <span className="text-xs text-app-gray-500">{formatNumber(billing?.creditBalance)} cr</span>
            </div>
          )}
        </button>}

        {/* Toggle Button (Desktop only) */}
        {!isMobile && (
          <button
            type="button"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            onClick={toggleCollapse}
            className={`flex items-center gap-3 px-3 py-2 text-sm text-app-gray-500 hover:bg-app-gray-50 rounded-xl w-full transition-colors ${collapsed ? 'justify-center' : ''}`}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
            {!collapsed && <span>Collapse</span>}
          </button>
        )}

        {/* User / Logout */}
        {user && !collapsed && (
          <div className="flex items-center gap-3 px-3 py-2">
            {/* Simple user info could go here */}
          </div>
        )}
      </div>

      <Dialog open={usageDialogOpen} onOpenChange={setUsageDialogOpen}>
        <DialogContent className="max-w-lg rounded-3xl bg-white p-6 shadow-xl">
          <DialogHeader>
            <DialogTitle>Current usage</DialogTitle>
            <DialogDescription>
              This shows your current credit-cycle usage. Blank books and blank pages do not consume credits.
            </DialogDescription>
          </DialogHeader>

          {usageLoading ? (
            <div className="flex items-center justify-center py-10 text-app-gray-600">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Loading usage summary...
            </div>
          ) : usageError ? (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
              {usageError}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-2xl border border-app-gray-200 px-4 py-3">
                  <p className="text-xs uppercase tracking-[0.2em] text-app-gray-500">Credits used</p>
                  <p className="mt-1 text-xl font-semibold text-app-gray-900">
                    {formatNumber(usageSummary?.billing?.usedCreditsThisCycle)}
                  </p>
                </div>
                <div className="rounded-2xl border border-app-gray-200 px-4 py-3">
                  <p className="text-xs uppercase tracking-[0.2em] text-app-gray-500">Credits left</p>
                  <p className="mt-1 text-xl font-semibold text-app-gray-900">
                    {formatNumber(usageSummary?.billing?.creditBalance)}
                  </p>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-2xl border border-app-gray-200 px-4 py-3">
                  <p className="text-xs uppercase tracking-[0.2em] text-app-gray-500">Input tokens</p>
                  <p className="mt-1 text-lg font-semibold text-app-gray-900">
                    {formatNumber(usageSummary?.summary?.inputTokens)}
                  </p>
                </div>
                <div className="rounded-2xl border border-app-gray-200 px-4 py-3">
                  <p className="text-xs uppercase tracking-[0.2em] text-app-gray-500">Output tokens</p>
                  <p className="mt-1 text-lg font-semibold text-app-gray-900">
                    {formatNumber(usageSummary?.summary?.outputTokens)}
                  </p>
                </div>
                <div className="rounded-2xl border border-app-gray-200 px-4 py-3">
                  <p className="text-xs uppercase tracking-[0.2em] text-app-gray-500">Images generated</p>
                  <p className="mt-1 text-lg font-semibold text-app-gray-900">
                    {formatNumber(usageSummary?.summary?.imagesGenerated)}
                  </p>
                </div>
                <div className="rounded-2xl border border-app-gray-200 px-4 py-3">
                  <p className="text-xs uppercase tracking-[0.2em] text-app-gray-500">Image output tokens</p>
                  <p className="mt-1 text-lg font-semibold text-app-gray-900">
                    {formatNumber(usageSummary?.summary?.imageOutputTokens)}
                  </p>
                </div>
                <div className="rounded-2xl border border-app-gray-200 px-4 py-3">
                  <p className="text-xs uppercase tracking-[0.2em] text-app-gray-500">Voice STT minutes</p>
                  <p className="mt-1 text-lg font-semibold text-app-gray-900">
                    {formatMinutes(usageSummary?.summary?.voiceSeconds)}
                  </p>
                </div>
                <div className="rounded-2xl border border-app-gray-200 px-4 py-3">
                  <p className="text-xs uppercase tracking-[0.2em] text-app-gray-500">TTS characters</p>
                  <p className="mt-1 text-lg font-semibold text-app-gray-900">
                    {formatNumber(usageSummary?.summary?.ttsCharacters)}
                  </p>
                </div>
              </div>

              <div className="rounded-2xl border border-app-gray-200 px-4 py-3">
                <p className="text-xs uppercase tracking-[0.2em] text-app-gray-500">This cycle started</p>
                <p className="mt-1 text-sm text-app-gray-700">
                  {usageSummary?.summary?.cycleStart ? new Date(usageSummary.summary.cycleStart).toLocaleString() : 'Not available'}
                </p>
              </div>

              <div className="flex justify-end">
                <Button type="button" variant="outline" onClick={() => setUsageDialogOpen(false)}>
                  Close
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

const Sidebar = ({ open, onClose, mode: suppliedMode }) => {
  const workspace = useWorkspace();
  const mode = suppliedMode || workspace?.mode || 'personal';
  // Initialize from localStorage or default to false (expanded)
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem('sidebarCollapsed') === 'true';
    } catch {
      return false;
    }
  });

  const toggleCollapse = () => {
    const newState = !collapsed;
    setCollapsed(newState);
    try {
      localStorage.setItem('sidebarCollapsed', String(newState));
    } catch (e) {
      console.error("Failed to save sidebar state", e);
    }
  };

  return (
    <>
      {/* Desktop sidebar */}
      <aside
        className={`hidden md:flex flex-col bg-white border-r border-app-gray-300 shadow-sm transition-all duration-300 ${collapsed ? 'w-20' : 'w-64'
          } matrix-surface-soft`}
      >
        <SidebarContent collapsed={collapsed} toggleCollapse={toggleCollapse} isMobile={false} mode={mode} />
      </aside>

      {/* Mobile drawer */}
      {open && (
        <div className="fixed inset-0 z-40 flex md:hidden">
          <button
            type="button"
            aria-label={mode === 'admin' ? 'Close admin navigation' : mode === 'enterprise' ? 'Close enterprise navigation' : 'Close personal navigation'}
            className="fixed inset-0 bg-black/30"
            onClick={onClose}
          />
          <div className="relative z-50 h-full w-72 bg-white border-r border-app-gray-300 shadow-appCard matrix-surface-soft">
            <SidebarContent onNavigate={onClose} collapsed={false} isMobile={true} mode={mode} />
          </div>
        </div>
      )}
    </>
  );
};

export default Sidebar;
