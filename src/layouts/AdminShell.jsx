import React, { useState } from 'react';
import Sidebar from '@/layouts/frame/Sidebar';
import PhoneHeader from '@/layouts/frame/PhoneHeader';
import { WorkspaceProfileMenu } from '@/components/workspace/WorkspaceMenu';

const AdminShell = ({ children }) => {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex h-screen bg-background text-foreground" data-testid="admin-shell">
      <Sidebar mode="admin" open={open} onClose={() => setOpen(false)} />
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <PhoneHeader menuLabel="Open admin navigation" menuOpen={open} onMenuClick={() => setOpen((value) => !value)} title="Platform administration">
          <WorkspaceProfileMenu mode="admin" />
        </PhoneHeader>
        <header className="hidden h-[49px] shrink-0 items-center border-b border-border bg-background px-4 md:flex">
          <p className="text-control font-medium">Platform administration</p>
        </header>
        <main className="flex-1 overflow-y-auto">{children}</main>
      </div>
    </div>
  );
};

export default AdminShell;
