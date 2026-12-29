import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useWorkspace } from '@/context/WorkspaceContext';
import SidebarNav from '@/layouts/frame/SidebarNav';
import { SIDEBAR_WIDTH, useSidebarWidth } from '@/layouts/frame/useSidebarWidth';
import { cn } from '@/lib/utils';

const Sidebar = ({ open, onClose, onSearch, mode: suppliedMode }) => {
  const workspace = useWorkspace();
  const mode = suppliedMode || workspace?.mode || 'personal';
  // Initialize from localStorage or default to false (expanded)
  const [savedCollapsed, setSavedCollapsed] = useState(() => {
    try {
      return localStorage.getItem('sidebarCollapsed') === 'true';
    } catch {
      return false;
    }
  });

  // An open book has its own chapter list, so the menu starts as icons there. Opening it lasts until the
  // person leaves that book, and never changes the choice saved for the rest of the app.
  const bookId = useLocation().pathname.match(/^\/book\/([^/]+)/)?.[1];
  // Kept for this tab, because the preview and a refresh start a new menu.
  const [openInBook, setOpenInBook] = useState(() => {
    try {
      return sessionStorage.getItem('sidebarOpenInBook');
    } catch {
      return null;
    }
  });
  const collapsed = bookId ? openInBook !== bookId : savedCollapsed;
  if (openInBook && openInBook !== bookId) setOpenInBook(null);
  useEffect(() => {
    try {
      if (openInBook) sessionStorage.setItem('sidebarOpenInBook', openInBook);
      else sessionStorage.removeItem('sidebarOpenInBook');
    } catch {
      // The menu still works without it.
    }
  }, [openInBook]);

  const setCollapsed = (next) => {
    if (bookId) {
      setOpenInBook(next ? null : bookId);
      return;
    }
    setSavedCollapsed(next);
    try {
      localStorage.setItem('sidebarCollapsed', String(next));
    } catch (e) {
      console.error("Failed to save sidebar state", e);
    }
  };
  const sidebar = useSidebarWidth({ collapsed, setCollapsed, inBook: !!bookId });

  return (
    <>
      {/* Desktop sidebar */}
      <aside
        ref={sidebar.panelRef}
        style={{ width: sidebar.width }}
        className={cn(
          'hidden md:flex app-sidebar relative shrink-0 flex-col bg-sidebar border-r border-border matrix-surface-soft',
          !sidebar.resizing && 'transition-[width] duration-200 motion-reduce:transition-none',
        )}
      >
        <SidebarNav collapsed={collapsed} toggleCollapse={() => setCollapsed(!collapsed)} isMobile={false} mode={mode} onSearch={onSearch} />
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize sidebar"
          aria-valuenow={sidebar.width}
          aria-valuemin={SIDEBAR_WIDTH.collapsed}
          aria-valuemax={SIDEBAR_WIDTH.max}
          tabIndex={0}
          title="Drag to resize. Double-click for the normal size."
          data-testid="sidebar-resize"
          className="group/edge absolute inset-y-0 -right-[5px] z-30 w-[9px] cursor-col-resize touch-none focus-visible:outline-none"
          {...sidebar.handleProps}
        >
          <span
            aria-hidden="true"
            className={cn(
              'absolute inset-y-0 left-[3px] w-0.5 transition-colors group-hover/edge:bg-foreground/30 group-focus-visible/edge:bg-ring',
              sidebar.resizing && 'bg-foreground/50',
            )}
          />
        </div>
      </aside>

      {/* Phone drawer: opens below the header, which stays in view */}
      {open && (
        <div className="fixed inset-x-0 bottom-0 top-bar z-40 flex md:hidden">
          <button
            type="button"
            aria-label={mode === 'admin' ? 'Close admin navigation' : mode === 'enterprise' ? 'Close enterprise navigation' : 'Close personal navigation'}
            className="absolute inset-0 bg-black/30"
            onClick={onClose}
          />
          <div className="relative z-50 h-full app-sidebar w-[280px] max-w-[85vw] bg-sidebar border-r border-border shadow-appCard matrix-surface-soft">
            <SidebarNav onNavigate={onClose} collapsed={false} isMobile={true} mode={mode} onSearch={onSearch && (() => { onClose(); onSearch(); })} />
          </div>
        </div>
      )}
    </>
  );
};

export default Sidebar;
