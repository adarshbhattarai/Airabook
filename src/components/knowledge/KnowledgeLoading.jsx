import React from 'react';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import styles from './KnowledgeLoading.module.css';

function Block({ className }) {
  return <div className={cn(styles.block, 'rounded-md', className)} />;
}

export function KnowledgeCollectionsSkeleton({ listView = false }) {
  return (
    <div aria-hidden="true" className={listView ? 'grid gap-3' : 'grid gap-4 sm:grid-cols-2 xl:grid-cols-3'}>
      {[0, 1, 2].map((item) => (
        <Card key={item} className={cn('flex gap-4 p-5 sm:p-6', listView ? 'items-center' : 'flex-col')}>
          <Block className={listView ? 'h-10 w-12 shrink-0 rounded-lg' : 'h-16 w-20 rounded-xl'} />
          <div className="min-w-0 flex-1 space-y-3">
            <Block className="h-4 w-3/5 max-w-48" />
            <Block className="h-3 w-4/5 max-w-72" />
            {!listView && <div className="mt-5 flex justify-between gap-4 border-t border-border pt-4">
              <Block className="h-3 w-16" />
              <Block className="h-3 w-20" />
            </div>}
          </div>
        </Card>
      ))}
    </div>
  );
}

export function KnowledgeFileSummarySkeleton() {
  return (
    <div aria-hidden="true" className="mb-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
      {[0, 1, 2, 3].map((item) => (
        <Card key={item} className="flex min-h-[108px] items-center gap-3 p-4 sm:gap-4 sm:p-5">
          <Block className="h-11 w-11 shrink-0 rounded-2xl lg:h-12 lg:w-12" />
          <div className="min-w-0 flex-1 space-y-2">
            <Block className="h-6 w-7" />
            <Block className="h-3 w-16 max-w-full" />
          </div>
        </Card>
      ))}
    </div>
  );
}

export function KnowledgeDocumentTableSkeleton() {
  return (
    <Card aria-hidden="true" className="mt-9 overflow-hidden">
      <div className="space-y-5 border-b border-border p-4 sm:p-5">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <Block className="h-5 w-28" />
          <Block className="h-10 w-full lg:w-60" />
        </div>
        <Block className="h-11 w-full rounded-xl" />
      </div>
      <div className="divide-y divide-border">
        {[0, 1, 2].map((item) => (
          <div key={item} className="grid grid-cols-[minmax(0,1fr)_4rem] items-center gap-4 p-4 sm:grid-cols-[minmax(0,2fr)_repeat(2,minmax(0,1fr))_4rem] sm:p-5">
            <div className="flex min-w-0 items-center gap-3">
              <Block className="h-5 w-4 shrink-0" />
              <Block className="h-3 w-3/4 max-w-48" />
            </div>
            <Block className="hidden h-3 w-2/3 sm:block" />
            <Block className="hidden h-3 w-3/4 sm:block" />
            <Block className="h-6 w-full rounded-full" />
          </div>
        ))}
      </div>
    </Card>
  );
}

export function KnowledgePageSkeleton({ detail, label }) {
  return (
    <div className="mx-auto max-w-[1480px] px-5 py-7 sm:px-8 sm:py-9 xl:px-12">
      <p role="status" className="sr-only">{label}</p>
      <div aria-hidden="true">
        {detail && <Block className="mb-6 h-5 w-48 max-w-full" />}
        <div className="mb-7 flex flex-col items-start justify-between gap-4 sm:flex-row">
          <div className="w-full flex-1 space-y-3">
            <Block className={detail ? 'h-11 w-16 rounded-xl' : 'h-3 w-32'} />
            <Block className="h-8 w-64 max-w-full" />
            <Block className="h-4 w-full max-w-96" />
            <Block className="h-4 w-40" />
          </div>
          <Block className="h-10 w-32" />
        </div>
        <KnowledgeFileSummarySkeleton />
        {!detail && <>
          <Block className="mb-5 h-5 w-28" />
          <Block className="mb-5 h-10 w-full sm:max-w-xs" />
          <KnowledgeCollectionsSkeleton />
        </>}
        <KnowledgeDocumentTableSkeleton />
      </div>
    </div>
  );
}
