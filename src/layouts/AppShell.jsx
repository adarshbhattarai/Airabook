import React, { useState } from 'react';
import { useLocation } from 'react-router-dom';
import Sidebar from '@/layouts/frame/Sidebar';
import MobileTopBar from '@/layouts/frame/MobileTopBar';
import AppHeader from '@/layouts/frame/AppHeader';
import SearchPalette from '@/components/search/SearchPalette';
import { useSearchPalette } from '@/components/search/useSearchPalette';
import EmulatorHealthBanner from '@/components/app/EmulatorHealthBanner';
import EmailVerificationNotice from '@/components/app/EmailVerificationNotice';
import { WorkspaceProvider, useWorkspace } from '@/context/WorkspaceContext';
import { ErrorState, LoadingState } from '@/components/app/PageStates';
import { PageContent } from '@/components/app/PageTitle';

const SharedAppShell = ({ children }) => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useSearchPalette();
  const workspace = useWorkspace();
  const { pathname } = useLocation();
  const isAdministration = pathname === '/v2/enterprise-home/administration';

  return (
    <div className="flex h-screen bg-background text-foreground">
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} onSearch={() => setSearchOpen(true)} />

      <div className="min-w-0 flex-1 flex flex-col overflow-hidden">
        <MobileTopBar menuOpen={sidebarOpen} onMenuClick={() => setSidebarOpen((open) => !open)} onSearch={() => setSearchOpen(true)} />
        <AppHeader />
        <EmailVerificationNotice />
        <EmulatorHealthBanner />
        <main className="flex-1 overflow-y-auto">
          {workspace.error && <ErrorState title="Workspace access couldn't load" description={workspace.error} onRetry={workspace.retry} retryLabel="Retry workspace access" />}
          {isAdministration
            ? workspace.loading ? <PageContent><LoadingState label="Loading administration…" /></PageContent>
              : !workspace.error && children
            : children}
        </main>
      </div>
      <SearchPalette mode={workspace.mode} open={searchOpen} onOpenChange={setSearchOpen} />
    </div>
  );
};

const AppShell = ({ children }) => <WorkspaceProvider><SharedAppShell>{children}</SharedAppShell></WorkspaceProvider>;

export default AppShell;


