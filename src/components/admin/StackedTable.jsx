import React from 'react';
import { TableCell, TableRow, listCellClass } from '@/components/ui/table';
import { cn } from '@/lib/utils';

// Admin lists are tables. On a phone each row becomes a block and names its own values, so nothing scrolls sideways.
export const stackedHeadClass = 'max-md:sr-only';

export const StackedRow = ({ className, ...props }) => (
  <TableRow className={cn('max-md:block max-md:px-4 max-md:py-3.5', className)} {...props} />
);

export const StackedCell = ({ label, className, children, ...props }) => (
  <TableCell
    className={cn(listCellClass, 'py-2.5 first:pl-5 last:pr-5 max-md:h-auto max-md:px-0 max-md:py-1 max-md:first:pl-0 max-md:last:pr-0',
      label ? 'max-md:flex max-md:items-baseline max-md:gap-3' : 'max-md:block', className)}
    {...props}
  >
    {label && <span className="w-24 shrink-0 text-small text-muted-foreground md:hidden">{label}</span>}
    {label ? <div className="min-w-0 [overflow-wrap:anywhere]">{children}</div> : children}
  </TableCell>
);

/** One full-width row for loading, empty and error messages. */
export const MessageRow = ({ colSpan, className, children }) => (
  <TableRow className="hover:bg-transparent max-md:block">
    <TableCell colSpan={colSpan} className={cn('px-5 py-12 text-center text-control text-muted-foreground max-md:block', className)}>{children}</TableCell>
  </TableRow>
);

export const LoadingRows = ({ colSpan, children }) => (
  <MessageRow colSpan={colSpan} className="py-5 text-left">
    <p role="status" className="mb-4">{children}</p>
    <div aria-hidden="true" className="space-y-3 motion-safe:animate-pulse">
      {[0, 1, 2].map((row) => <div key={row} className="h-11 rounded-control bg-muted" />)}
    </div>
  </MessageRow>
);
