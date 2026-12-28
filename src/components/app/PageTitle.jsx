import React from 'react';
import { cn } from '@/lib/utils';

/** Page width and padding shared by every page inside the app frame. */
export const PageContent = ({ className, ...props }) => (
  <div className={cn('mx-auto w-full max-w-[1196px] px-4 py-6 md:p-8', className)} {...props} />
);

/** Page title with an optional muted description and actions on the right. Pass headingRef to move focus to it. */
const PageTitle = ({ title, description, actions, headingRef, className }) => (
  <div className={cn('mb-6 flex flex-wrap items-start justify-between gap-x-4 gap-y-3', className)}>
    <div className="min-w-0">
      <h1 ref={headingRef} tabIndex={headingRef ? -1 : undefined} className="break-words text-title text-foreground focus:outline-none">{title}</h1>
      {description && <p className="mt-1 max-w-3xl whitespace-pre-line break-words text-control text-muted-foreground">{description}</p>}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
  </div>
);

export default PageTitle;
