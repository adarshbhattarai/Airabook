import React from 'react';
import { useLocation } from 'react-router-dom';
import { Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { WorkspaceProfileMenu } from '@/components/workspace/WorkspaceMenu';
import { useWorkspace } from '@/context/WorkspaceContext';
import NotificationsMenu from '@/layouts/frame/NotificationsMenu';
import PhoneHeader from '@/layouts/frame/PhoneHeader';
import { getPageName } from '@/layouts/frame/pageNames';

const MobileTopBar = ({ menuOpen, onMenuClick, onSearch }) => {
  const workspace = useWorkspace();
  const { pathname } = useLocation();

  return (
    <PhoneHeader
      menuLabel={workspace?.mode === 'enterprise' ? 'Open enterprise navigation' : 'Open personal navigation'}
      menuOpen={menuOpen}
      onMenuClick={onMenuClick}
      title={getPageName(pathname)}
    >
      <Button type="button" variant="ghost" size="icon" className="h-11 w-11 shrink-0" aria-label="Search" onClick={onSearch} data-testid="phone-search">
        <Search aria-hidden="true" className="h-icon-lg w-icon-lg" />
      </Button>
      <NotificationsMenu pageSize={10} className="h-11 w-11" />
      <WorkspaceProfileMenu />
    </PhoneHeader>
  );
};

export default MobileTopBar;
