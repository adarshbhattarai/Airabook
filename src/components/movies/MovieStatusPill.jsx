import React from 'react';
import { Loader2 } from 'lucide-react';
import StatusDot from '@/components/app/StatusDot';
import { cn } from '@/lib/utils';

const TONES = { waiting: 'warning', done: 'success', error: 'danger', idle: 'neutral' };

/** `status` is the `{label, tone}` that `movieStatus`, `itemStatus` and `clipStatus` return. */
export default function MovieStatusPill({ status, className, ...props }) {
  const classes = cn('shrink-0 whitespace-nowrap text-small text-muted-foreground', className);
  if (status.tone !== 'active') return <StatusDot tone={TONES[status.tone]} className={classes} {...props}>{status.label}</StatusDot>;
  return (
    <span className={cn('inline-flex items-center gap-1.5', classes)} {...props}>
      <Loader2 aria-hidden="true" className="h-3 w-3 animate-spin" />
      {status.label}
    </span>
  );
}
