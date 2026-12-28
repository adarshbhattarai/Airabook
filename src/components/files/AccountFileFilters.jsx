import React from 'react';
import { RefreshCw, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'conversation', label: 'Conversations' },
  { id: 'page', label: 'Books/pages' },
];

const Field = ({ label, className, children }) => (
  <label className={`block text-small text-muted-foreground ${className}`}>{label}<span className="relative mt-1 block">{children}</span></label>
);

/** Location tabs, Refresh, and the name, type and size filters of My files. `listId` is the list the tabs filter. */
export default function AccountFileFilters({
  filter, onFilterChange, onRefresh, loading, searchInput, setSearchInput, documentType, setDocumentType,
  minSizeMb, setMinSizeMb, maxSizeMb, setMaxSizeMb, setPage, listId,
}) {
  return (
    <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
      <div className="flex w-full flex-wrap items-center justify-between gap-2">
        <Tabs variant="pill" value={filter} onValueChange={onFilterChange}>
          <TabsList aria-label="Filter files">
            {FILTERS.map((item) => <TabsTrigger key={item.id} value={item.id} aria-controls={listId}>{item.label}</TabsTrigger>)}
          </TabsList>
        </Tabs>
        <Button type="button" variant="outline" size="sm" onClick={() => onRefresh()} disabled={loading} className="gap-1.5"><RefreshCw aria-hidden="true" className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />Refresh</Button>
      </div>
      <div className="grid w-full grid-cols-2 gap-2.5 sm:w-auto sm:grid-cols-[245px_150px_110px_110px]">
        <Field label="Search files" className="col-span-2 sm:col-span-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input type="search" value={searchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder="Search by filename" className="pl-8 text-foreground" />
        </Field>
        <Field label="File type" className="col-span-2 sm:col-span-1">
          <NativeSelect value={documentType} onChange={(event) => { setDocumentType(event.target.value); setPage(0); }}>
            <option value="">All types</option>
            <option value="PDF">PDF</option>
            <option value="MARKDOWN">Markdown</option>
            <option value="DOCX">Word (.docx)</option>
          </NativeSelect>
        </Field>
        <Field label="Min size (MB)">
          <Input type="number" min="0" step="0.1" value={minSizeMb} onChange={(event) => { setMinSizeMb(event.target.value); setPage(0); }} placeholder="Any" className="text-foreground" />
        </Field>
        <Field label="Max size (MB)">
          <Input type="number" min="0" step="0.1" value={maxSizeMb} onChange={(event) => { setMaxSizeMb(event.target.value); setPage(0); }} placeholder="Any" className="text-foreground" />
        </Field>
      </div>
    </div>
  );
}
