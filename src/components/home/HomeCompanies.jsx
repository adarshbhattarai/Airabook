import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useTheme } from '@/context/ThemeContext';
import { cn } from '@/lib/utils';
import { COMPANY_POINTS } from './homeContent';
import { Container, Lead, PICTURE_FRAME, SectionTitle } from './homeParts';

const Customer = () => (
  <article className="mt-12 grid overflow-hidden rounded-[18px] bg-[var(--home-customer)] text-foreground md:mt-[88px] md:grid-cols-[1fr_1.1fr]">
    <div className="grid min-h-[210px] place-items-center bg-[#9e1b32] md:min-h-[340px]">
      <img src="/home/gurkha-encounters.png" alt="Gurkha Encounters" width="180" height="54" loading="lazy" className="h-[66px] w-[220px] min-[1101px]:h-[81px] min-[1101px]:w-[270px]" />
    </div>
    <div className="self-center px-[22px] py-[26px] md:px-12 md:py-11">
      <p className="text-body font-medium text-[#1457ff] [.theme-dark_&]:text-[#6f9dff] [.theme-matrix_&]:text-brand">Our first enterprise customer</p>
      <h3 className="mt-3 text-balance text-[24px] font-semibold leading-[1.18] tracking-[-0.026em] md:text-[30px]">Gurkha Encounters runs journeys across the Himalaya.</h3>
      <p className="mt-3.5 text-[17px] leading-[1.55] text-muted-foreground">A travel agency in Kathmandu, with treks, peak climbs, family holidays and tailor-made trips in Nepal, Tibet, Bhutan and India.</p>
      <a href="https://gurkhaencounters.com/" target="_blank" rel="noopener" className="mt-[22px] inline-flex min-h-11 items-center gap-[7px] rounded-control font-medium underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        Visit gurkhaencounters.com<ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
      </a>
    </div>
  </article>
);

const HomeCompanies = () => {
  const { theme } = useTheme();
  return (
    <section id="companies" className="scroll-mt-14 bg-[var(--home-company)] py-[68px] md:py-[104px]">
      {/* The band is dark in the light theme too, so what stands on it uses the dark colors. */}
      <div className={cn('text-foreground', theme === 'light' && 'theme-dark')}>
        <Container className="grid items-center gap-10 md:grid-cols-[1.1fr_1fr] min-[1101px]:gap-16">
          <div>
            <SectionTitle>For companies: documents that answer back.</SectionTitle>
            <Lead>Collect your guides and policies in a Knowledge Base, then put a chatbot on your website that answers only from them.</Lead>
            <ul className="mb-[34px] mt-7 grid gap-3 text-body">
              {COMPANY_POINTS.map((point) => <li key={point} className="flex items-center gap-[11px]"><Check aria-hidden="true" className="h-4 w-4 shrink-0" />{point}</li>)}
            </ul>
            <Button asChild className="h-[42px] px-[18px]"><Link to="/v2/enterprise-signup">Request a workspace</Link></Button>
          </div>
          <img
            src="/home/chatbot-setup.webp"
            alt="Setting up a website chatbot in Airabook, with a live preview beside the settings"
            width="1440"
            height="900"
            loading="lazy"
            decoding="async"
            className={cn('block aspect-[1.22] h-auto w-full object-cover object-right-top', PICTURE_FRAME)}
          />
        </Container>
      </div>
      <Container><Customer /></Container>
    </section>
  );
};

export default HomeCompanies;
