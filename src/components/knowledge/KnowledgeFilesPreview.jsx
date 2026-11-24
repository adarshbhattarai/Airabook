import React, { useId, useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock3, FileCode, Files, FileText, Filter, RefreshCw, Search } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { WorkspaceBadge } from '@/components/workspace/WorkspaceUI';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuLabel, DropdownMenuRadioGroup,
  DropdownMenuRadioItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { knowledgeBaseMockCollections, knowledgeBaseMockFiles } from '@/data/knowledgeBaseMock';
import ConfirmKnowledgeRemoval from '@/components/knowledge/ConfirmKnowledgeRemoval';
import KnowledgeDocumentDialog from '@/components/knowledge/KnowledgeDocumentDialog';

const statuses = [
  { id: 'all', label: 'All files', metric: 'Files', icon: Files, tone: 'info' },
  { id: 'uploaded', label: 'Session only', tone: 'info', icon: Clock3 },
  { id: 'ready', label: 'Ready', metric: 'Ready', icon: CheckCircle2, tone: 'success' },
  { id: 'processing', label: 'Processing', metric: 'Processing', icon: RefreshCw, tone: 'warning' },
  { id: 'attention', label: 'Need attention', metric: 'Need attention', icon: AlertTriangle, tone: 'danger' },
];

export function KnowledgeFileSummary({ files = knowledgeBaseMockFiles }) {
  return (
    <section aria-label="Sample document summary" className="mb-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
      {statuses.filter((item) => item.id !== 'uploaded').map(({ id, metric, icon: Icon, tone }) => (
        <Card key={id} className="flex min-h-[108px] items-center gap-3 p-4 sm:gap-4 sm:p-5">
          <WorkspaceBadge tone={tone} aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl p-0 lg:h-12 lg:w-12">
            <Icon className="h-6 w-6" strokeWidth={1.8} />
          </WorkspaceBadge>
          <div className="min-w-0"><p className="text-3xl font-semibold leading-none tracking-tight text-foreground">{files.filter((file) => id === 'all' || file.status === id).length}</p><p className="mt-2 text-sm leading-5 text-muted-foreground">{metric}</p></div>
        </Card>
      ))}
    </section>
  );
}

export default function KnowledgeFilesPreview({ files = knowledgeBaseMockFiles, collections = knowledgeBaseMockCollections,
  heading = 'Documents', showHeading = true, tableLabel = 'Sample knowledge files', hideCollection = false, onRemoveFile }) {
  const headingId = useId();
  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');
  const [type, setType] = useState('all');
  const filtered = files.filter((file) => (status === 'all' || file.status === status)
    && (type === 'all' || file.type === type)
    && file.name.toLowerCase().includes(search.trim().toLowerCase()));

  const clearFilters = () => { setStatus('all'); setSearch(''); setType('all'); };
  const hasFilters = status !== 'all' || !!search || type !== 'all';
  const typeLabels = { PDF: 'PDF document', DOCX: 'Word document', MD: 'Markdown' };

  return (
    <section aria-labelledby={headingId} className="mt-9">
      <Card className="overflow-hidden">
        <div className="space-y-5 border-b border-border p-4 sm:p-5">
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
            <div>
              <h2 id={headingId} className={showHeading ? 'text-lg font-semibold text-foreground' : 'sr-only'}>{heading}</h2>
              <p className="mt-1 text-sm text-muted-foreground">Browse your files and open a document to view its details.</p>
            </div>
            <div className="flex w-full gap-2 lg:w-auto">
              <div className="relative min-w-0 flex-1 lg:w-60">
                <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input type="search" aria-label="Search files" placeholder="Search by file name…" value={search} onChange={(event) => setSearch(event.target.value)} className="h-11 bg-background pl-9 text-base" />
              </div>
              <DropdownMenu>
                <DropdownMenuTrigger asChild><Button type="button" variant="outline" className="shrink-0 gap-2 px-3 text-sm"><Filter aria-hidden="true" className="h-4 w-4" />{type === 'all' ? 'Filter' : typeLabels[type]}</Button></DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuLabel>File type</DropdownMenuLabel>
                  <DropdownMenuRadioGroup value={type} onValueChange={setType}>
                    {[['all', 'All types'], ['PDF', 'PDF'], ['DOCX', 'Word document'], ['MD', 'Markdown']].map(([value, label]) => <DropdownMenuRadioItem key={value} value={value}>{label}</DropdownMenuRadioItem>)}
                  </DropdownMenuRadioGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
          <div role="group" aria-label="Filter files by status" className="flex flex-wrap gap-1 rounded-xl border border-border bg-muted/40 p-1">
            {statuses.filter((item) => item.id !== 'uploaded' || status === 'uploaded' || files.some((file) => file.status === 'uploaded')).map(({ id, label }) => {
              const count = files.filter((file) => id === 'all' || file.status === id).length;
              return <button key={id} type="button" aria-label={`${label} (${count})`} aria-pressed={status === id} onClick={() => setStatus(id)}
                className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${status === id ? 'bg-card text-primary shadow-sm ring-1 ring-border' : 'text-muted-foreground hover:bg-card/70 hover:text-foreground'}`}>
                {label}<span aria-hidden="true" className={`min-w-6 rounded-md px-1.5 py-0.5 text-center text-xs font-semibold ${status === id ? 'bg-primary/10 text-primary' : 'bg-background text-muted-foreground'}`}>{count}</span>
              </button>;
            })}
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[880px] text-left text-base" aria-label={tableLabel}>
            <thead className="bg-muted/30 text-sm text-muted-foreground"><tr>
              {['File name', ...(!hideCollection ? ['Collection'] : []), 'Uploaded by', 'Date uploaded', 'Status', ...(onRemoveFile ? ['Actions'] : [])].map((label) => <th key={label} scope="col" className="whitespace-nowrap px-5 py-3.5 font-medium">{label}</th>)}
            </tr></thead>
            <tbody className="divide-y divide-border">
              {filtered.map((file) => {
                const state = statuses.find((item) => item.id === file.status);
                const StatusIcon = state.icon;
                const TypeIcon = file.type === 'MD' ? FileCode : FileText;
                const collection = collections.find((item) => item.id === file.collectionId);
                const size = Number.isFinite(file.sizeBytes) ? file.sizeBytes < 1024 ? `${file.sizeBytes} B` : `${(file.sizeBytes / 1024).toLocaleString(undefined, { maximumFractionDigits: 1 })} KiB` : '';
                return <tr key={file.id} className="transition-colors hover:bg-muted/30 focus-within:bg-primary/5">
                  <th scope="row" className="w-[32%] min-w-[240px] px-5 py-3.5 font-medium">
                    <div className="flex min-w-0 items-center gap-3">
                      <WorkspaceBadge aria-hidden="true" tone={file.type === 'PDF' ? 'danger' : file.type === 'DOCX' ? 'info' : 'neutral'} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl p-0"><TypeIcon className="h-5 w-5" strokeWidth={1.7} /></WorkspaceBadge>
                      <div className="min-w-0"><KnowledgeDocumentDialog file={file} collection={collection} onRemove={onRemoveFile ? () => onRemoveFile(file.id) : undefined} /><p className="mt-1 text-sm font-normal text-muted-foreground">{typeLabels[file.type] || file.type}{size && ` · ${size}`}</p></div>
                    </div>
                  </th>
                  {!hideCollection && <td className="px-5 py-3.5 text-sm text-muted-foreground"><span className="block max-w-48 break-words [overflow-wrap:anywhere]">{collection?.name || '—'}</span></td>}
                  <td className="px-5 py-3.5 text-sm"><span className="flex items-center gap-2.5"><span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-muted text-xs font-semibold text-muted-foreground">{file.uploadedBy.split(' ').map((part) => part[0]).join('')}</span><span className="text-muted-foreground">{file.uploadedBy}</span></span></td>
                  <td className="whitespace-nowrap px-5 py-3.5 text-sm text-muted-foreground"><time dateTime={file.uploadedAt}>{new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(`${file.uploadedAt}T12:00:00`))}</time></td>
                  <td className="px-5 py-3.5"><WorkspaceBadge tone={state.tone} className="gap-1.5 px-2.5 py-1 text-xs"><StatusIcon aria-hidden="true" className="h-3.5 w-3.5" />{state.label}</WorkspaceBadge></td>
                  {onRemoveFile && <td className="px-5 py-3.5"><ConfirmKnowledgeRemoval name={file.name} onConfirm={() => onRemoveFile(file.id)} compact /></td>}
                </tr>;
              })}
              {!filtered.length && <tr><td colSpan={(hideCollection ? 4 : 5) + (onRemoveFile ? 1 : 0)} className="px-5 py-12 text-center"><Search aria-hidden="true" className="mx-auto mb-3 h-7 w-7 text-muted-foreground" /><p className="font-semibold">No files found</p><p className="mt-2 text-sm text-muted-foreground">Try another search or clear the filters.</p><Button type="button" variant="outline" size="sm" className="mt-5" onClick={clearFilters}>Clear file filters</Button></td></tr>}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-5 py-3 text-sm text-muted-foreground">
          <p role="status">Showing {filtered.length} of {files.length} {files.length === 1 ? 'file' : 'files'}</p>
          {hasFilters && filtered.length > 0 && <button type="button" className="rounded-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={clearFilters}>Clear filters</button>}
        </div>
      </Card>
    </section>
  );
}
