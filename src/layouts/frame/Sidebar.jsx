import React, { useState } from 'react';
import { useWorkspace } from '@/context/WorkspaceContext';
import SidebarNav from '@/layouts/frame/SidebarNav';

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
        className={`hidden md:flex app-sidebar shrink-0 flex-col bg-sidebar border-r border-border transition-[width] duration-200 motion-reduce:transition-none ${collapsed ? 'w-[60px]' : 'w-[244px]'
          } matrix-surface-soft`}
      >
        <SidebarNav collapsed={collapsed} toggleCollapse={toggleCollapse} isMobile={false} mode={mode} />
      </aside>

      {/* Phone drawer: opens below the header, which stays in view */}
      {open && (
        <div className="fixed inset-x-0 bottom-0 top-[49px] z-40 flex md:hidden">
          <button
            type="button"
            aria-label={mode === 'admin' ? 'Close admin navigation' : mode === 'enterprise' ? 'Close enterprise navigation' : 'Close personal navigation'}
            className="absolute inset-0 bg-black/30"
            onClick={onClose}
          />
          <div className="relative z-50 h-full app-sidebar w-[280px] max-w-[85vw] bg-sidebar border-r border-border shadow-appCard matrix-surface-soft">
            <SidebarNav onNavigate={onClose} collapsed={false} isMobile={true} mode={mode} />
          </div>
        </div>
      )}
    </>
  );
};

export default Sidebar;
