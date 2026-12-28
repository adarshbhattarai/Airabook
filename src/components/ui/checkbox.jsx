import React from 'react';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

// A native checkbox with the app's look, so labels, forms and the keyboard work as usual.
// Use onChange, as with any input. className styles the box wrapper.
export const Checkbox = React.forwardRef(({ className, ...props }, ref) => (
  <span className={cn('relative inline-flex h-4 w-4 shrink-0', className)}>
    <input
      ref={ref}
      type="checkbox"
      className={
        'peer h-full w-full cursor-pointer appearance-none rounded border border-input bg-background transition-colors ' +
        'checked:!border-primary checked:!bg-primary focus-visible:outline-none focus-visible:ring-2 ' +
        'focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background ' +
        'disabled:cursor-not-allowed disabled:opacity-50'
      }
      {...props}
    />
    <Check
      aria-hidden="true"
      strokeWidth={3}
      className="pointer-events-none absolute inset-0 m-auto hidden h-3 w-3 text-primary-foreground peer-checked:block"
    />
  </span>
));

Checkbox.displayName = 'Checkbox';
