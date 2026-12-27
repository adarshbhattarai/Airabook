import React from 'react';

const Bar = ({ className }) => <div className={`animate-pulse rounded-control bg-muted ${className}`} />;

/** The editor's outline while the book is loading. */
export default function BookLoading() {
  return (
    <div className="flex h-full overflow-hidden bg-background">
      <div className="hidden w-[272px] shrink-0 flex-col gap-3 border-r border-border bg-sidebar p-4 md:flex">
        <Bar className="h-5 w-24" />
        <div className="flex gap-3 pb-2">
          <Bar className="h-14 w-[42px]" />
          <Bar className="h-5 w-32" />
        </div>
        <Bar className="h-7" />
        <Bar className="h-7" />
        <Bar className="h-7" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex h-[49px] items-center border-b border-border px-4">
          <Bar className="h-5 w-48" />
        </div>
        <div className="mx-auto max-w-[775px] space-y-4 px-5 pt-8 md:px-10 md:pt-16">
          <Bar className="h-8 w-64 max-w-full" />
          <Bar className="h-4 w-40" />
          <Bar className="h-40" />
        </div>
      </div>
    </div>
  );
}
