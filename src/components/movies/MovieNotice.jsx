import React from 'react';
import { cn } from '@/lib/utils';

const TONES = {
  error: 'border-destructive/30 bg-destructive/10 text-destructive [.theme-matrix_&]:!text-red-300',
  warning: 'border-warning/40 bg-warning/10 text-foreground',
};

/** A line above the page that says what went wrong or what to know. */
export default function MovieNotice({ tone = 'error', className, ...props }) {
  return <p className={cn('rounded-control border px-3 py-2 text-control', TONES[tone], className)} {...props} />;
}
