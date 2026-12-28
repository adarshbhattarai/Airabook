import React from 'react';
import { cn } from '@/lib/utils';

const dotColors = {
  neutral: 'bg-muted-foreground',
  info: 'bg-muted-foreground',
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-destructive',
};

/** A small colored dot and a word, for the state of a row. The word carries the meaning. */
const StatusDot = ({ tone = 'neutral', className, children, ...props }) => (
  <span className={cn('inline-flex min-w-0 max-w-full items-center gap-2 text-control', className)} {...props}>
    <span aria-hidden="true" className={cn('h-[7px] w-[7px] shrink-0 rounded-full', dotColors[tone] || dotColors.neutral)} />
    {children}
  </span>
);

export default StatusDot;
