import React from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

/** One bordered strip of facts. Each has a `label`, a `value` and an optional muted `detail`. A null value shows a placeholder. */
const FactStrip = ({ facts, className, ...props }) => (
  <dl
    className={cn(
      'grid grid-cols-2 gap-px overflow-hidden rounded-card border border-border bg-border',
      facts.length === 4 && 'lg:grid-cols-4',
      className,
    )}
    {...props}
  >
    {facts.map(({ label, value, detail }) => (
      <div key={label} className="min-w-0 bg-card px-4 py-3">
        <dt className="text-small text-muted-foreground">{label}</dt>
        <dd className="mt-0.5 break-words text-body font-medium text-foreground">{value == null ? <Skeleton className="my-1 h-4 w-20" /> : value}</dd>
        {detail && <dd className="mt-0.5 break-words text-small text-muted-foreground">{detail}</dd>}
      </div>
    ))}
  </dl>
);

export default FactStrip;
