import React from 'react';
import { useTheme } from '@/context/ThemeContext';
import { cn } from '@/lib/utils';

export const Container = ({ className, ...props }) => <div className={cn('mx-auto w-full max-w-[1200px] px-5 md:px-8', className)} {...props} />;

export const SectionTitle = ({ className, ...props }) => (
  <h2 className={cn('max-w-[20ch] text-balance text-[clamp(30px,3.5vw,46px)] font-semibold leading-[1.1] tracking-[-0.035em]', className)} {...props} />
);

export const Lead = ({ className, ...props }) => (
  <p className={cn('mt-3.5 max-w-[52ch] text-pretty text-[16.5px] leading-[1.55] text-muted-foreground md:text-[18px]', className)} {...props} />
);

export const Brand = () => (
  <span className="flex items-center gap-[9px] text-section text-foreground">
    <span aria-hidden="true" className="flex h-[26px] w-[26px] items-center justify-center rounded-control bg-brand">
      <img src="/brand/airabook-mark.svg" alt="" className="sidebar-brand-logo h-4 w-4 object-contain" />
    </span>
    Airabook
  </span>
);

/** The wing of the logo as a large, quiet shape behind a section. */
export const Wing = ({ className }) => (
  <svg aria-hidden="true" viewBox="0 0 100 100" className={cn('pointer-events-none absolute fill-[var(--home-wing)]', className)}>
    <path fillRule="evenodd" d="M8 90C8 42 38 10 89 10A3 3 0 0 1 92 13V30A3 3 0 0 1 89 33C48 33 20 52 8 90Z M17 82C28 54 50 39 78 39A3 3 0 0 1 81 42V57A3 3 0 0 1 78 60C52 60 32 66 17 82Z M23 84C36 71 50 66 66 66A3 3 0 0 1 69 69V82A3 3 0 0 1 66 85C48 85 36 83 23 84Z" />
  </svg>
);

export const WindowFrame = ({ className, children }) => (
  <div className={cn('relative overflow-clip rounded-[13px] bg-background shadow-[0_30px_80px_rgba(20,24,30,0.34)]', className)}>
    <div aria-hidden="true" className="flex gap-2 border-b border-border px-4 py-[13px]">
      {['bg-[#ff5f57]', 'bg-[#febc2e]', 'bg-[#28c840]'].map((color) => (
        <span key={color} className={cn('h-3 w-3 rounded-full shadow-[inset_0_0_0_0.5px_rgba(0,0,0,0.14)]', color)} />
      ))}
    </div>
    {children}
  </div>
);

/** A picture of the app in the visitor's own theme. */
export const AppPicture = ({ name, className, ...props }) => {
  const { theme } = useTheme();
  return <img src={`/home/${name}-${theme}.webp`} loading="lazy" decoding="async" className={cn('block h-auto w-full', className)} {...props} />;
};

export const PICTURE_FRAME = 'rounded-dialog shadow-[0_0_0_1px_hsl(var(--border)),0_14px_40px_rgba(20,24,30,0.12)]';
