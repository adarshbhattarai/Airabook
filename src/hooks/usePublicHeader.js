import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { toast } from '@/components/ui/use-toast';
import { useAuth } from '@/context/AuthContext';

/** What the header outside the app shows and does: the marketing pages and the sign-in pages draw it differently. */
export const usePublicHeader = () => {
  const [isOpen, setIsOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, appUser, logout } = useAuth();

  const handleBilling = () => {
    navigate('/billing');
    setIsOpen(false);
  };

  const handleLogout = async () => {
    await logout();
    navigate('/');
    toast({
      title: "👋 You\'ve been logged out.",
      description: "See you again soon!",
    });
  };

  const homePath = user ? '/dashboard' : '/';

  const navItems = [
    { name: 'Home', path: homePath, public: true },
    { name: 'Dashboard', path: '/dashboard', public: false },
    // { name: 'Notes', path: '/notes', public: false },
  ];

  const hiddenPaths = ['/', '/login', '/signup', '/v2/login', '/v2/personal-login', '/v2/personal-signup'];
  const isHiddenPage = hiddenPaths.includes(location.pathname);

  const visibleNavItems = navItems.filter(item => {
    if (isHiddenPage && item.name === 'Home') return false;
    return item.public || user;
  });

  const userName = appUser?.displayName || user?.displayName || 'User';
  const avatarUrl = user?.photoURL;

  return {
    isOpen, setIsOpen, location, user, userName, avatarUrl, homePath, visibleNavItems, showPlans: !isHiddenPage, handleBilling, handleLogout,
  };
};
