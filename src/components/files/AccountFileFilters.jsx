import React, { useId, useState } from 'react';
import { Filter, RefreshCw, Search } from 'lucide-react';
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
  <label className={`block text-small text-muted-foreground ${className || ''}`}>{label}<span className="mt-1 block">{children}</span></label>
);

/**
 * One row with the location tabs, the search and Refresh. The Filter button opens the type and size filters
 * under it and counts the ones in use, so a hidden filter is never a surprise. `listId` is the list the tabs filter.
 */
export default function AccountFileFilters({
  filter, onFilterChange, onRefresh, loading, searchInput, setSearchInput, documentType, setDocumentType,
  minSizeMb, setMinSizeMb, maxSizeMb, setMaxSizeMb, setPage, listId,
}) {
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const activeCount = [documentType, minSizeMb, maxSizeMb].filter((value) => value !== '').length;
  const clear = () => { setDocumentType(''); setMinSizeMb(''); setMaxSizeMb(''); setPage(0); };

  return (
    <div className="mb-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs variant="pill" value={filter} onValueChange={onFilterChange}>
          <TabsList aria-label="Filter files">
            {FILTERS.map((item) => <TabsTrigger key={item.id} value={item.id} aria-controls={listId}>{item.label}</TabsTrigger>)}
          </TabsList>
        </Tabs>
        <div className="flex w-full items-center gap-2 sm:w-auto">
          <div className="relative min-w-0 flex-1 sm:w-[245px] sm:flex-none">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input type="search" aria-label="Search files" value={searchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder="Search files" className="pl-8" />
          </div>
          <Button type="button" variant="outline" className="shrink-0 gap-1.5" aria-expanded={open} aria-controls={panelId}
            data-testid="file-filter-toggle" onClick={() => setOpen((current) => !current)}>
            <Filter aria-hidden="true" className="h-4 w-4" />Filter{activeCount > 0 && <span className="text-muted-foreground">{activeCount}</span>}
          </Button>
          <Button type="button" variant="ghost" size="icon" className="shrink-0 text-muted-foreground" aria-label="Refresh" title="Refresh"
            onClick={() => onRefresh()} disabled={loading}>
            <RefreshCw aria-hidden="true" className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </Button>
        </div>
      </div>
      <div id={panelId} hidden={!open} data-testid="file-filter-panel">
        <div className="mt-3 flex flex-wrap items-end gap-2.5 sm:justify-end">
          <Field label="File type" className="w-full sm:w-[150px]">
            <NativeSelect value={documentType} onChange={(event) => { setDocumentType(event.target.value); setPage(0); }}>
              <option value="">All types</option>
              <option value="PDF">PDF</option>
              <option value="MARKDOWN">Markdown</option>
              <option value="DOCX">Word (.docx)</option>
            </NativeSelect>
          </Field>
          <Field label="Min size (MB)" className="min-w-0 flex-1 sm:w-[110px] sm:flex-none">
            <Input type="number" min="0" step="0.1" value={minSizeMb} onChange={(event) => { setMinSizeMb(event.target.value); setPage(0); }} placeholder="Any" className="text-foreground" />
          </Field>
          <Field label="Max size (MB)" className="min-w-0 flex-1 sm:w-[110px] sm:flex-none">
            <Input type="number" min="0" step="0.1" value={maxSizeMb} onChange={(event) => { setMaxSizeMb(event.target.value); setPage(0); }} placeholder="Any" className="text-foreground" />
          </Field>
          <Button type="button" variant="ghost" disabled={!activeCount} onClick={clear}>Clear</Button>
        </div>
      </div>
    </div>
  );
}
