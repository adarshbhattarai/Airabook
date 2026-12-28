import React from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { FOOTER_GROUPS } from './homeContent';
import { AppPicture, Brand, Container, SectionTitle, WindowFrame, Wing } from './homeParts';

export const HomeClosing = ({ startPath }) => (
  <section className="relative h-[440px] overflow-clip bg-[var(--home-tint)] text-center md:h-[640px]">
    <Wing className="left-[-8%] top-[4%] w-[62%]" />
    <Container className="relative pt-[84px]">
      <SectionTitle className="mx-auto">Your first page is waiting.</SectionTitle>
      <Button asChild className="mt-[26px] h-[46px] rounded-menu px-5 text-[16px]"><Link to={startPath}>Start writing free</Link></Button>
      <WindowFrame className="mx-auto mt-9 w-full max-w-[980px] text-left md:mt-[52px]">
        <AppPicture name="dashboard" width="1440" height="900" alt="The Airabook dashboard, asking what you want to create" className="max-w-none max-md:ml-[-60%] max-md:w-[210%]" />
      </WindowFrame>
    </Container>
  </section>
);

const FOOTER_LINK = 'rounded-control text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';
const FooterItem = ({ label, to, href }) => {
  if (to) return <Link to={to} className={FOOTER_LINK}>{label}</Link>;
  if (href) return <a href={href} className={FOOTER_LINK}>{label}</a>;
  return <span className="text-muted-foreground">{label}</span>;
};

export const HomeFooter = () => (
  <footer>
    <Container className="grid grid-cols-2 gap-8 pb-8 pt-14 md:grid-cols-[2fr_1fr_1fr_1fr]">
      <div className="max-md:col-span-full"><Brand /></div>
      {FOOTER_GROUPS.map((group) => (
        <div key={group.title}>
          <h3 className="mb-2.5 text-control font-semibold">{group.title}</h3>
          <ul className="text-body">{group.items.map((item) => <li key={item.label} className="py-1"><FooterItem {...item} /></li>)}</ul>
        </div>
      ))}
      <p className="col-span-full mt-5 text-small text-muted-foreground">© 2026 Airabook</p>
    </Container>
  </footer>
);
