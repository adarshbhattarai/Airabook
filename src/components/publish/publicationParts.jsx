import React, { useEffect } from 'react';
import { Button } from '@/components/ui/button';

export const retryPart = (failures, error) => !error.replaced && failures < 2;

export const Status = ({ children }) => (
  <p role="status" className="flex items-center justify-center gap-2 py-20 text-control text-muted-foreground">{children}</p>
);

export const LoadError = ({ message, retry }) => (
  <div role="alert" className="py-20 text-center text-control">
    <p>{message}</p>
    <Button type="button" variant="outline" className="mt-4" onClick={retry}>Try again</Button>
  </div>
);

/** Loads the publication again when its open version was replaced. Returns what "Try again" should do. */
export function useReplacedVersion({ error, refetch }, reload) {
  useEffect(() => {
    if (error?.replaced) reload();
  }, [error, reload]);
  return error?.replaced ? reload : refetch;
}
