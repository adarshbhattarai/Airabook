import React from 'react';
import { useLocation } from 'react-router-dom';
import ThemeToggle from '@/components/app/ThemeToggle';
import { HeaderActionsSlot } from '@/layouts/frame/HeaderActions';
import HeaderSearch from '@/layouts/frame/HeaderSearch';
import NotificationsMenu from '@/layouts/frame/NotificationsMenu';
import { getPageName } from '@/layouts/frame/pageNames';

const AppHeader = () => {
  const { pathname } = useLocation();

  return (
    <header className="relative z-40 hidden h-[49px] shrink-0 items-center gap-4 border-b border-border bg-background px-4 text-foreground md:flex">
      <div data-testid="header-page-name" className="min-w-0 flex-1 truncate text-control font-medium">{getPageName(pathname)}</div>
      <HeaderSearch />
      <HeaderActionsSlot screen="desktop" className="flex shrink-0 items-center empty:hidden" />
      <div className="flex shrink-0 items-center gap-1">
        <ThemeToggle />
        <NotificationsMenu pageSize={15} backdrop />
      </div>
    </header>
  );
};

export default AppHeader;
