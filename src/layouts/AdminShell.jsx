import React, { useState } from 'react';
import Sidebar from '@/layouts/frame/Sidebar';
import PhoneHeader from '@/layouts/frame/PhoneHeader';
import SearchPalette from '@/components/search/SearchPalette';
import { useSearchPalette } from '@/components/search/useSearchPalette';
import { WorkspaceProfileMenu } from '@/components/workspace/WorkspaceMenu';

const AdminShell = ({ children }) => {
  const [open, setOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useSearchPalette();
  return (
    <div className="flex h-screen bg-background text-foreground" data-testid="admin-shell">
      <Sidebar mode="admin" open={open} onClose={() => setOpen(false)} />
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <PhoneHeader menuLabel="Open admin navigation" menuOpen={open} onMenuClick={() => setOpen((value) => !value)} title="Platform administration">
          <WorkspaceProfileMenu mode="admin" />
        </PhoneHeader>
        <header className="hidden h-bar shrink-0 items-center border-b border-border bg-background px-4 md:flex">
          <p className="text-control font-medium">Platform administration</p>
        </header>
        <main className="flex-1 overflow-y-auto">{children}</main>
      </div>
      <SearchPalette mode="admin" open={searchOpen} onOpenChange={setSearchOpen} />
    </div>
  );
};

export default AdminShell;
