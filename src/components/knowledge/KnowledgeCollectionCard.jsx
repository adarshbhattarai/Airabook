import React from 'react';
import { Folder } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { formatKnowledgeFileDate } from '@/components/knowledge/knowledgeFileDisplay';

/** One collection as a grid card or a list row. `children` are its actions; `documentCount` is null while unknown. */
export default function KnowledgeCollectionCard({ collection, listView, path, documentCount, children }) {
  return (
    <Card as="article" aria-label={collection.name} className={cn('flex flex-col transition-colors hover:border-input', listView && 'lg:flex-row lg:items-center')}>
      <Link to={path} aria-label={`Open ${collection.name}`}
        className={cn(
          'flex min-w-0 flex-1 gap-3 rounded-card p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
          listView && 'flex-wrap sm:flex-nowrap',
        )}>
        <Folder aria-hidden="true" className="mt-0.5 h-icon-lg w-icon-lg shrink-0 text-muted-foreground" />
        <div className="min-w-0 flex-1 basis-32">
          <h3 className="break-words text-body font-medium text-foreground">{collection.name}</h3>
          <p className="mt-0.5 whitespace-pre-wrap break-words text-control text-muted-foreground">{collection.description || 'No description provided.'}</p>
          {!listView && <CollectionFacts collection={collection} documentCount={documentCount} className="mt-3" />}
        </div>
        {listView && <CollectionFacts collection={collection} documentCount={documentCount} className="w-full pl-[30px] sm:w-44 sm:flex-col sm:pl-0" />}
      </Link>
      {children && <div className={cn('flex flex-wrap items-center border-t border-border px-1.5 py-1.5 [&>button]:gap-1 [&>button]:px-1.5', listView && 'lg:border-t-0 lg:px-3')}>{children}</div>}
    </Card>
  );
}

const CollectionFacts = ({ collection, documentCount, className }) => (
  <div className={cn('flex shrink-0 flex-wrap gap-x-3 gap-y-0.5 text-small text-muted-foreground', className)}>
    {documentCount !== null && <span>{documentCount} {documentCount === 1 ? 'document' : 'documents'}</span>}
    <span>Created <time dateTime={collection.createdAt}>{formatKnowledgeFileDate(collection.createdAt)}</time></span>
  </div>
);
