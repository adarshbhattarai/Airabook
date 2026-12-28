import React from 'react';
import { cn } from '@/lib/utils';
import { FEATURES } from './homeContent';
import { AppPicture, Container, PICTURE_FRAME, SectionTitle } from './homeParts';

const FeatureCard = ({ title, text, picture, isWide = false, className, pictureClassName }) => (
  <article
    className={cn(
      'overflow-clip rounded-[16px]',
      isWide
        ? 'grid items-center gap-[18px] px-5 pb-[22px] pt-5 md:grid-cols-[1fr_1.45fr] md:gap-9 md:px-[26px] md:py-7'
        : 'flex h-[370px] flex-col gap-5 px-5 pt-5 md:h-[420px] md:px-[26px] md:pt-[26px]',
      className,
    )}
  >
    <div>
      <h3 className="text-[19px] font-semibold leading-tight tracking-[-0.022em] md:text-[20px]">{title}</h3>
      <p className="mt-1.5 max-w-[44ch] text-[15px] leading-normal text-app-gray-700">{text}</p>
    </div>
    <AppPicture {...picture} className={cn('shrink-0', PICTURE_FRAME, pictureClassName)} />
  </article>
);

const HomeFeatures = () => (
  <section id="features" className="scroll-mt-14 py-[72px] md:py-28">
    <Container>
      <SectionTitle>Made for the stories people actually keep.</SectionTitle>
      <div className="mt-7 grid gap-3.5 md:mt-9 md:grid-cols-12 md:gap-4">
        {FEATURES.map((feature) => <FeatureCard key={feature.title} {...feature} />)}
      </div>
    </Container>
  </section>
);

export default HomeFeatures;
