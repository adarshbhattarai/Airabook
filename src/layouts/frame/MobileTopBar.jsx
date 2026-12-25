import React from 'react';
import { useLocation } from 'react-router-dom';
import { WorkspaceProfileMenu } from '@/components/workspace/WorkspaceMenu';
import { useWorkspace } from '@/context/WorkspaceContext';
import NotificationsMenu from '@/layouts/frame/NotificationsMenu';
import PhoneHeader from '@/layouts/frame/PhoneHeader';
import { getPageName } from '@/layouts/frame/pageNames';

const MobileTopBar = ({ menuOpen, onMenuClick }) => {
  const workspace = useWorkspace();
  const { pathname } = useLocation();

  return (
    <PhoneHeader
      menuLabel={workspace?.mode === 'enterprise' ? 'Open enterprise navigation' : 'Open personal navigation'}
      menuOpen={menuOpen}
      onMenuClick={onMenuClick}
      title={getPageName(pathname)}
    >
      <NotificationsMenu pageSize={10} className="h-11 w-11" />
      <WorkspaceProfileMenu />
    </PhoneHeader>
  );
};

export default MobileTopBar;
