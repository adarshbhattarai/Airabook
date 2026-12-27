import React from 'react';
import { cn } from '@/lib/utils';

const SummaryCard = ({ title, rows = [], className }) => (
  <section className={cn('border-t border-border pt-5', className)}>
    <h2 className="text-control font-semibold text-foreground">{title}</h2>
    <p className="mt-0.5 text-small text-muted-foreground">A quick overview of what we&apos;ll prepare for you.</p>
    <dl className="mt-4 space-y-2.5">
      {rows.map((row) => (
        <div key={row.label} className="flex items-baseline justify-between gap-4">
          <dt className="shrink-0 text-small text-muted-foreground">{row.label}</dt>
          <dd className="min-w-0 break-words text-right text-control text-foreground">{row.value}</dd>
        </div>
      ))}
    </dl>
  </section>
);

export default SummaryCard;
