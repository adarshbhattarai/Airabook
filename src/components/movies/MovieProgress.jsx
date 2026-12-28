import React from 'react';
import { Loader2 } from 'lucide-react';

const ProgressBar = ({ label, value }) => (
  <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value}
    className="mt-3 h-2 overflow-hidden rounded-full bg-muted">
    <div className={`h-full rounded-full bg-primary ${value == null ? 'w-1/3 animate-pulse' : ''}`}
      style={value == null ? undefined : { width: `${value}%` }} />
  </div>
);

/** What is being made now, with a bar. Without a `value` the bar only shows that work goes on. */
export default function MovieProgress({ title, children, value }) {
  return (
    <section role="status" className="rounded-card border border-border bg-card p-4" data-testid="movie-progress">
      <p className="flex items-center gap-2 text-control font-medium text-foreground">
        <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />{title}
      </p>
      <p className="mt-1 text-control text-muted-foreground">{children}</p>
      <ProgressBar label={title} value={value} />
    </section>
  );
}
