import { useWorkspace } from '@/context/WorkspaceContext';
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, Check, ChevronsUpDown, Loader2, LogOut, ShieldCheck, User } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useWorkspaceMenu } from '@/hooks/useWorkspaceMenu';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuPortal, DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubContent,
  DropdownMenuSubTrigger, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';

const menuClass = 'w-72 max-w-[calc(100vw-2rem)] max-h-[var(--radix-dropdown-menu-content-available-height)] overflow-y-auto border border-border bg-card p-2 text-foreground shadow-xl';
const itemClass = 'min-h-11 gap-3 px-3 py-2.5 text-base focus:bg-muted';

const DestinationItems = ({ menu, onSelected, disabled = false }) => (
  <>
    {menu.loading && <div role="status" className="flex items-center gap-2 px-3 py-3 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Loading workspaces…</div>}
    {menu.error && <div role="alert" className="px-3 py-2 text-sm !text-destructive">{menu.error}</div>}
    {menu.error && <DropdownMenuItem className={itemClass} disabled={!!menu.busy || disabled} onSelect={(event) => { event.preventDefault(); menu.load(); }}>Try again</DropdownMenuItem>}
    {!menu.loading && menu.destinations.map((destination) => {
      const active = String(menu.selectedId) === String(destination.id);
      const Icon = destination.type === 'ENTERPRISE' ? Building2 : destination.type === 'ADMIN' ? ShieldCheck : User;
      return <DropdownMenuItem key={destination.id} role="menuitemradio" aria-checked={active}
        className={`${itemClass} ${active ? 'bg-muted font-medium' : ''}`} disabled={!!menu.busy || disabled}
        onSelect={(event) => { event.preventDefault(); menu.select(destination.id, onSelected); }}>
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary"><Icon aria-hidden="true" className="h-4 w-4" /></span>
        <span className="min-w-0 flex-1 break-words">{destination.label}</span>
        {active && <Check aria-hidden="true" className="h-4 w-4 shrink-0" />}
      </DropdownMenuItem>;
    })}
    {!menu.loading && !menu.error && !menu.destinations.length && <p className="px-3 py-3 text-sm text-muted-foreground">No active workspaces available.</p>}
  </>
);

/**
 * Shared profile menu across Personal, Enterprise, and platform administration.
 * `placement` is where its button sits: the phone header or the sidebar's account row.
 */
export const WorkspaceProfileMenu = ({ mode: suppliedMode, account, placement = 'header', collapsed = false }) => {
  const inSidebar = placement === 'sidebar';
  const workspace = useWorkspace();
  const mode = suppliedMode || workspace?.mode || 'personal';
  const { user, appUser, logout } = useAuth();
  const navigate = useNavigate();
  const menu = useWorkspaceMenu({ mode, account });
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [compact, setCompact] = useState(() => window.matchMedia('(max-width: 639px)').matches);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState('');
  const name = appUser?.displayName || user?.displayName || 'Your account';
  const email = appUser?.email || user?.email || '';

  useEffect(() => {
    const query = window.matchMedia('(max-width: 639px)');
    const update = () => setCompact(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  const signOut = async () => {
    setLoggingOut(true);
    setLogoutError('');
    try { await logout(); setOpen(false); navigate('/v2/personal-login', { replace: true }); }
    catch (error) { setLogoutError(error.message || 'Unable to sign out. Please try again.'); }
    finally { setLoggingOut(false); }
  };
  const close = () => setOpen(false);

  return <DropdownMenu open={open} onOpenChange={(next) => {
    setOpen(next); setExpanded(false); setLogoutError(''); if (next && !menu.busy) menu.load();
  }}>
    <DropdownMenuTrigger asChild>
      <button type="button" aria-label="Open profile menu" disabled={loggingOut}
        title={inSidebar && collapsed ? name : undefined}
        className={cn(
          'flex items-center rounded-control text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          inSidebar ? 'h-10 w-full gap-[9px] px-2 data-[state=open]:bg-accent' : 'h-11 min-w-11 shrink-0 justify-center gap-2 px-1.5',
          collapsed && 'justify-center px-0',
        )}>
        {user?.photoURL ? <img src={user.photoURL} alt="" className="h-[26px] w-[26px] shrink-0 rounded-full object-cover" />
          : <span className="app-avatar-fallback flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full bg-app-iris text-small font-semibold text-[var(--app-action-text)]">{name.charAt(0).toUpperCase()}</span>}
        {inSidebar
          ? !collapsed && <><span className="min-w-0 flex-1 truncate text-left text-control font-medium">{name}</span><ChevronsUpDown aria-hidden="true" className="h-4 w-4 shrink-0 text-muted-foreground" /></>
          : <span className="hidden max-w-28 truncate text-control font-medium sm:block">{name}</span>}
      </button>
    </DropdownMenuTrigger>
    <DropdownMenuContent side={inSidebar ? 'top' : 'bottom'} align={inSidebar ? 'start' : 'end'} className={menuClass} collisionPadding={12}>
      <DropdownMenuLabel className="px-3 py-3"><span className="block text-base font-semibold">{name}</span><span className="mt-1 block truncate text-sm font-normal text-muted-foreground">{email}</span></DropdownMenuLabel>
      <DropdownMenuSeparator />
      {compact ? <>
        <DropdownMenuItem className={itemClass} aria-expanded={expanded} onSelect={(event) => { event.preventDefault(); setExpanded((value) => !value); }}>
          <Building2 className="h-4 w-4" /><span><span className="block">Switch workspace</span><span className="block text-sm text-muted-foreground">{menu.currentLabel}</span></span>
        </DropdownMenuItem>
        {expanded && <DestinationItems menu={menu} onSelected={close} disabled={loggingOut} />}
      </> : <DropdownMenuSub open={expanded} onOpenChange={(next) => {
        // Once opened, keep this popover stable across async loading/error/retry
        // resizing. Selection, outside click, Escape, or ArrowLeft dismiss it.
        if (next) setExpanded(true);
      }}>
        <DropdownMenuSubTrigger className={itemClass} disabled={!!menu.busy || loggingOut}><Building2 className="h-4 w-4" /><span className="min-w-0 flex-1"><span className="block">Switch workspace</span><span className="block truncate text-sm text-muted-foreground">{menu.currentLabel}</span></span></DropdownMenuSubTrigger>
        <DropdownMenuPortal><DropdownMenuSubContent className={menuClass} collisionPadding={12} sideOffset={6} onEscapeKeyDown={close} onKeyDown={(event) => { if (event.key === 'ArrowLeft') setExpanded(false); }}><DropdownMenuLabel className="truncate px-3 text-sm font-normal text-muted-foreground">{email}</DropdownMenuLabel><DestinationItems menu={menu} onSelected={close} disabled={loggingOut} /></DropdownMenuSubContent></DropdownMenuPortal>
      </DropdownMenuSub>}
      {mode !== 'admin' && <DropdownMenuItem className={itemClass} onSelect={() => navigate(workspace?.pathFor('/settings') || '/settings')} disabled={!!menu.busy || loggingOut}><User className="h-4 w-4" />Profile Settings</DropdownMenuItem>}
      <DropdownMenuSeparator />
      {logoutError && <p role="alert" className="px-3 py-2 text-sm !text-destructive">{logoutError}</p>}
      <DropdownMenuItem className={`${itemClass} !text-destructive focus:!text-destructive`} disabled={!!menu.busy || loggingOut}
        onSelect={(event) => { event.preventDefault(); signOut(); }}><LogOut className="h-4 w-4" />{loggingOut ? 'Signing out…' : 'Sign out'}</DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>;
};
