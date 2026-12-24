import React from 'react';
import { Loader2 } from 'lucide-react';

const TONES = {
  active: 'border-indigo-200 bg-indigo-50 text-indigo-700',
  waiting: 'border-amber-200 bg-amber-50 text-amber-800',
  done: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  error: 'border-rose-200 bg-rose-50 text-rose-700',
  idle: 'border-app-gray-300 bg-app-gray-50 text-app-gray-600',
};

/** `status` is the `{label, tone}` that `movieStatus` and `itemStatus` return. */
export default function MovieStatusPill({ status, className = '', ...props }) {
  return (
    <span
      className={`movies-status-pill inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium ${TONES[status.tone]} ${className}`}
      {...props}
    >
      {status.tone === 'active' && <Loader2 aria-hidden="true" className="h-3 w-3 animate-spin" />}
      {status.label}
    </span>
  );
}
