import React from 'react';
import { cva } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1 whitespace-nowrap rounded-control border px-2 py-0.5 text-tiny font-medium',
  {
    variants: {
      variant: {
        default: 'border-transparent bg-selected text-foreground',
        outline: 'border-border text-muted-foreground',
        success: 'border-transparent bg-success/[0.07] text-success',
        warning: 'border-transparent bg-warning/[0.07] text-warning',
        danger: 'border-transparent bg-destructive/[0.07] text-destructive',
      },
    },
    defaultVariants: { variant: 'default' },
  },
);

export const Badge = React.forwardRef(({ className, variant, ...props }, ref) => (
  <span ref={ref} className={cn(badgeVariants({ variant }), className)} {...props} />
));

Badge.displayName = 'Badge';
