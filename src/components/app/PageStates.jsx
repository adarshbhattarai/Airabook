import React from 'react';
import { AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { LoadingRegion } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

const StateLayout = ({ icon: Icon, title, description, children, className, ...props }) => (
  <div className={cn('flex flex-col items-center px-4 py-12 text-center', className)} {...props}>
    <span className="mb-4 flex h-[48px] w-[48px] items-center justify-center rounded-card border border-border text-muted-foreground">
      <Icon aria-hidden="true" className="h-5 w-5" />
    </span>
    <h2 className="text-[19px] font-semibold leading-6 text-foreground">{title}</h2>
    {description && <p className="mt-1 max-w-md text-control text-muted-foreground">{description}</p>}
    {children && <div className="mt-5 flex flex-wrap justify-center gap-2">{children}</div>}
  </div>
);

/** Nothing here yet: an icon, a title, one line, and one or two buttons as children. */
export const EmptyState = (props) => <StateLayout {...props} />;

/** Says what failed and offers another try. */
export const ErrorState = ({ title, description, onRetry, retryLabel = 'Try again', retryTestId, retryDisabled, ...props }) => (
  <StateLayout role="alert" icon={AlertCircle} title={title} description={description} {...props}>
    {onRetry && <Button variant="outline" data-testid={retryTestId} disabled={retryDisabled} onClick={onRetry}>{retryLabel}</Button>}
  </StateLayout>
);

/** Pulsing placeholder blocks. `label` is what screen readers hear. */
export const LoadingState = ({ label = 'Loading…', rows = 3, className }) => (
  <LoadingRegion label={label} className={cn('space-y-3', className)}>
    <div aria-hidden="true" className="h-6 w-48 max-w-full animate-pulse rounded-control bg-muted motion-reduce:animate-none" />
    {Array.from({ length: rows }, (_, index) => (
      <div key={index} aria-hidden="true" className="h-16 animate-pulse rounded-card bg-muted motion-reduce:animate-none" />
    ))}
  </LoadingRegion>
);
