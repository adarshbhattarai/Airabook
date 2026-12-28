import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useWorkspace } from '@/context/WorkspaceContext';
import SidebarNav from '@/layouts/frame/SidebarNav';

const Sidebar = ({ open, onClose, onSearch, mode: suppliedMode }) => {
  const workspace = useWorkspace();
  const mode = suppliedMode || workspace?.mode || 'personal';
  // Initialize from localStorage or default to false (expanded)
  const [savedCollapsed, setCollapsed] = useState(() => {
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

  const toggleCollapse = () => {
    if (bookId) {
      setOpenInBook(collapsed ? bookId : null);
      return;
    }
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
        className={`hidden md:flex app-sidebar shrink-0 flex-col bg-sidebar border-r border-border transition-[width] duration-200 motion-reduce:transition-none ${collapsed ? 'w-[60px]' : 'w-[244px]'
          } matrix-surface-soft`}
      >
        <SidebarNav collapsed={collapsed} toggleCollapse={toggleCollapse} isMobile={false} mode={mode} onSearch={onSearch} />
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
