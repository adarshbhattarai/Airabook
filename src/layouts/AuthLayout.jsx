import React from 'react';
import { Link } from 'react-router-dom';
import { LogIn, LogOut, Menu, User as UserIcon, UserPlus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ThemeProvider } from '@/context/ThemeContext';
import { usePublicHeader } from '@/hooks/usePublicHeader';

const Person = ({ name, avatarUrl }) => (
  <span className="flex min-w-0 items-center gap-2 text-control font-medium text-foreground">
    {avatarUrl
      ? <img src={avatarUrl} alt={name} className="h-7 w-7 rounded-full" />
      : <span className="flex h-7 w-7 items-center justify-center rounded-full bg-muted text-muted-foreground"><UserIcon aria-hidden="true" className="h-4 w-4" /></span>}
    <span className="truncate">{name}</span>
  </span>
);

/** The sign-in, sign-up and reset pages: the public header in the app's own look, following the saved theme. */
const AuthHeader = () => {
  const {
    isOpen, setIsOpen, location, user, userName, avatarUrl, homePath, visibleNavItems, showPlans, handleBilling, handleLogout,
  } = usePublicHeader();
  const close = () => setIsOpen(false);
  const pageLinks = (className) => visibleNavItems.map((item) => (
    <Button key={item.name} asChild variant="ghost" className={className}>
      <Link to={item.path} onClick={close}>{item.name}</Link>
    </Button>
  ));

  return (
    <nav className="sticky top-0 z-50 border-b border-border bg-background">
      <div className="flex h-14 items-center justify-between gap-3 px-4 sm:px-6">
        <button
          type="button"
          onClick={() => { window.location.href = homePath; }}
          aria-label="Airabook home"
          className="flex items-center gap-2 rounded-control px-1 text-section text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span aria-hidden="true" className="flex h-[26px] w-[26px] items-center justify-center rounded-control bg-brand">
            <img src="/brand/airabook-mark.svg" alt="" className="sidebar-brand-logo h-4 w-4 object-contain" />
          </span>
          Airabook
        </button>

        <div className="hidden items-center gap-1.5 md:flex">
          {pageLinks('')}
          {showPlans && <Button variant="outline" onClick={handleBilling}>Plans & Credits</Button>}
          {user ? (
            <>
              <span className="mx-2 max-w-56"><Person name={userName} avatarUrl={avatarUrl} /></span>
              <Button variant="ghost" size="icon" onClick={handleLogout} aria-label="Logout" title="Logout"><LogOut aria-hidden="true" className="h-4 w-4" /></Button>
            </>
          ) : (
            <>
              <Button asChild variant="ghost"><Link to="/v2/login" state={location.state}>Login</Link></Button>
              <Button asChild variant="outline"><Link to="/v2/personal-signup" state={location.state}>Signup</Link></Button>
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5 md:hidden">
          {showPlans && <Button variant="outline" onClick={handleBilling}>Plans</Button>}
          <Button
            variant="ghost"
            size="icon"
            className="h-10 w-10"
            aria-label={isOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={isOpen}
            onClick={() => setIsOpen(!isOpen)}
          >
            {isOpen ? <X aria-hidden="true" className="h-5 w-5" /> : <Menu aria-hidden="true" className="h-5 w-5" />}
          </Button>
        </div>
      </div>

      {isOpen && (
        <div className="space-y-1 border-t border-border p-3 md:hidden">
          {user && <div className="px-3 py-2"><Person name={userName} avatarUrl={avatarUrl} /></div>}
          {pageLinks('h-10 w-full justify-start px-3')}
          {user ? (
            <Button variant="ghost" className="h-10 w-full justify-start gap-2 px-3" onClick={() => { handleLogout(); close(); }}><LogOut aria-hidden="true" className="h-4 w-4" />Logout</Button>
          ) : (
            <>
              <Button asChild variant="ghost" className="h-10 w-full justify-start gap-2 px-3"><Link to="/v2/login" state={location.state} onClick={close}><LogIn aria-hidden="true" className="h-4 w-4" />Login</Link></Button>
              <Button asChild variant="ghost" className="h-10 w-full justify-start gap-2 px-3"><Link to="/v2/personal-signup" state={location.state} onClick={close}><UserPlus aria-hidden="true" className="h-4 w-4" />Signup</Link></Button>
            </>
          )}
        </div>
      )}
    </nav>
  );
};

const AuthLayout = ({ children }) => (
  <ThemeProvider>
    <div className="min-h-screen bg-background text-foreground">
      <AuthHeader />
      <main>{children}</main>
    </div>
  </ThemeProvider>
);

export default AuthLayout;
