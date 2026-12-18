import React from 'react';
import { cn } from '@/lib/utils';
import { Card } from '@/components/ui/card';

// A placeholder block with a soft light sweep. Falls back to a static block when
// the user prefers reduced motion.
export const Skeleton = ({ className, ...props }) => (
  <div
    aria-hidden="true"
    className={cn(
      'relative overflow-hidden rounded-md bg-muted',
      'before:absolute before:inset-0 before:animate-shimmer before:bg-gradient-to-r',
      'before:from-transparent before:via-white/60 before:to-transparent dark:before:via-white/10',
      'motion-reduce:before:hidden',
      className,
    )}
    {...props}
  />
);

// Wraps skeleton shapes so screen readers (and tests) still get the loading text.
export const LoadingRegion = ({ label, className, children }) => (
  <div role="status" aria-label={label} aria-busy="true" className={className}>
    <span className="sr-only">{label}</span>
    {children}
  </div>
);

// Stacked cards: one row per item, title + detail on the left, action on the right.
export const SkeletonCardList = ({ label, rows = 2, className }) => (
  <LoadingRegion label={label} className={cn('space-y-3', className)}>
    {Array.from({ length: rows }, (_, index) => (
      <Card key={index} className="flex items-center justify-between gap-4 p-5">
        <div className="min-w-0 flex-1 space-y-2.5">
          <Skeleton className="h-4 w-2/5" />
          <Skeleton className="h-3.5 w-3/5" />
          <Skeleton className="h-5 w-20 rounded-full" />
        </div>
        <Skeleton className="h-10 w-24 shrink-0 rounded-xl" />
      </Card>
    ))}
  </LoadingRegion>
);

// Grid of cards with an icon block, a title and two lines of text.
export const SkeletonCardGrid = ({ label, count = 3, className }) => (
  <LoadingRegion label={label} className={cn('grid gap-4 sm:grid-cols-2 xl:grid-cols-3', className)}>
    {Array.from({ length: count }, (_, index) => (
      <Card key={index} className="p-5 sm:p-6">
        <Skeleton className="mb-4 h-16 w-20 rounded-xl" />
        <Skeleton className="h-4 w-1/2" />
        <Skeleton className="mt-3 h-3.5 w-full" />
        <Skeleton className="mt-2 h-3.5 w-4/5" />
      </Card>
    ))}
  </LoadingRegion>
);

// Table-like rows: avatar line with name/email, then short columns.
export const SkeletonRows = ({ label, rows = 4, columns = 3, className }) => (
  <LoadingRegion label={label} className={cn('divide-y divide-border', className)}>
    {Array.from({ length: rows }, (_, index) => (
      <div key={index} className="flex items-center gap-6 px-5 py-4">
        <div className="min-w-0 flex-1 space-y-2">
          <Skeleton className="h-4 w-40 max-w-full" />
          <Skeleton className="h-3.5 w-56 max-w-full" />
        </div>
        {Array.from({ length: columns }, (_, column) => (
          <Skeleton key={column} className="hidden h-4 w-16 sm:block" />
        ))}
      </div>
    ))}
  </LoadingRegion>
);

// Simple stacked lines, for small panels such as checkbox lists.
export const SkeletonLines = ({ label, lines = 3, className }) => (
  <LoadingRegion label={label} className={cn('space-y-2.5', className)}>
    {Array.from({ length: lines }, (_, index) => (
      <div key={index} className="flex items-center gap-3 px-2 py-1.5">
        <Skeleton className="h-4 w-4 shrink-0 rounded" />
        <Skeleton className={cn('h-4', index % 2 ? 'w-1/2' : 'w-2/3')} />
      </div>
    ))}
  </LoadingRegion>
);
