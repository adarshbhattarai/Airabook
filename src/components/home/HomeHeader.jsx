import React from 'react';
import { Link } from 'react-router-dom';
import { LogOut, User as UserIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { usePublicHeader } from '@/hooks/usePublicHeader';
import { SECTION_LINKS } from './homeContent';
import { Brand, Container } from './homeParts';

const HomeHeader = () => {
  const { user, userName, avatarUrl, homePath, location, handleLogout } = usePublicHeader();

  return (
    <header className="sticky top-0 z-50 bg-background py-3.5" data-testid="home-header">
      <Container className="flex items-center gap-2 md:gap-7">
        <Link to={homePath} aria-label="Airabook home" className="rounded-control focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><Brand /></Link>
        <nav aria-label="Main" className="hidden flex-1 items-center gap-6 md:flex">
          {SECTION_LINKS.map((link) => (
            <a key={link.href} href={link.href} className="rounded-control text-control font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{link.label}</a>
          ))}
        </nav>
        <div className="ml-auto flex min-w-0 items-center gap-1.5 sm:gap-2.5">
          {user ? (
            <>
              <span className="flex min-w-0 items-center gap-2 text-control font-medium">
                {avatarUrl
                  ? <img src={avatarUrl} alt={userName} className="h-7 w-7 rounded-full" />
                  : <span className="flex h-7 w-7 items-center justify-center rounded-full bg-muted text-muted-foreground"><UserIcon aria-hidden="true" className="h-4 w-4" /></span>}
                <span className="hidden max-w-40 truncate sm:block">{userName}</span>
              </span>
              <Button variant="ghost" size="icon" onClick={handleLogout} aria-label="Logout" title="Logout" className="max-md:h-10 max-md:w-10"><LogOut aria-hidden="true" className="h-4 w-4" /></Button>
              <Button asChild className="max-md:h-10"><Link to="/dashboard">Dashboard</Link></Button>
            </>
          ) : (
            <>
              <Button asChild variant="ghost" className="max-md:h-10"><Link to="/v2/login" state={location.state}>Log in</Link></Button>
              <Button asChild className="max-md:h-10"><Link to="/v2/personal-signup" state={location.state}>Start writing</Link></Button>
            </>
          )}
        </div>
      </Container>
    </header>
  );
};

export default HomeHeader;
