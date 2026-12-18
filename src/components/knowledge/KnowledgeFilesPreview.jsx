import React, { useEffect, useId, useRef, useState } from 'react';
import { AlertTriangle, BookOpen, CheckCircle2, Files, FileText, Filter, Loader2, RefreshCw, Search, Trash2 } from 'lucide-react';
import { AccountFileTablePagination, SortableFileHeader } from '@/components/files/AccountFileTableControls';
import FileReadSwitch from '@/components/files/FileReadSwitch';
import FileChatbotSwitch from '@/components/files/FileChatbotSwitch';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { WorkspaceBadge } from '@/components/workspace/WorkspaceUI';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuLabel, DropdownMenuRadioGroup,
  DropdownMenuRadioItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { KnowledgeDocumentPreviewDialog } from '@/components/knowledge/KnowledgeDocumentDialog';
import { canIndexKnowledgeFile, formatKnowledgeFileDate, getKnowledgeFileStatus, knowledgeFileStatuses, knowledgeFileTypes } from '@/components/knowledge/knowledgeFileDisplay';
import { formatFileSize, getLocalAccountFilesPage } from '@/services/accountFilesService';

const statuses = [
  { id: 'all', label: 'All files', metric: 'Files', icon: Files, tone: 'info' },
  { id: 'uploaded', ...knowledgeFileStatuses.uploaded },
  { id: 'ready', metric: 'Ready', icon: CheckCircle2, ...knowledgeFileStatuses.ready },
  { id: 'processing', metric: 'Processing', icon: RefreshCw, ...knowledgeFileStatuses.processing },
  { id: 'attention', metric: 'Needs attention', icon: AlertTriangle, ...knowledgeFileStatuses.attention },
];
const processingLabels = {
  uploaded: 'Stored · not processed',
  ready: 'Ready for AI search',
  processing: 'Preparing for AI search',
  attention: 'Indexing failed',
};
const sortableColumns = [['File', 'name'], ['Type', 'documentType'], ['Size', 'sizeBytes'], ['Uploaded', 'createdAt']];
const headerStyle = 'h-10 whitespace-nowrap text-xs font-semibold uppercase tracking-wide text-muted-foreground';
const actionsStyle = 'sticky right-0 border-l border-border px-2.5 shadow-[-8px_0_12px_-10px_rgba(0,0,0,0.3)]';

export function KnowledgeFileSummary({ files }) {
  return (
    <section aria-label="Document summary" className="mb-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
      {statuses.filter((item) => item.id !== 'uploaded').map(({ id, metric, icon: Icon, tone }) => (
        <Card key={id} className="flex min-h-[108px] items-center gap-3 p-4 sm:gap-4 sm:p-5">
          <WorkspaceBadge tone={tone} aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl p-0 lg:h-12 lg:w-12">
            <Icon className="h-6 w-6" strokeWidth={1.8} />
          </WorkspaceBadge>
          <div className="min-w-0"><p className="text-3xl font-semibold leading-none tracking-tight text-foreground">{files.filter((file) => id === 'all' || getKnowledgeFileStatus(file) === id).length}</p><p className="mt-2 text-sm leading-5 text-muted-foreground">{metric}</p></div>
        </Card>
      ))}
    </section>
  );
}

const noPublication = () => ({});

export default function KnowledgeFilesPreview({ accountId, files, collections, indexingFor, publicationFor = noPublication, onDeleteFile,
  tableLabel = 'Knowledge Base documents', hideCollection = false }) {
  const headingId = useId();
  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');
  const [type, setType] = useState('all');
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(25);
  const [{ sortBy, direction }, setSort] = useState({ sortBy: 'createdAt', direction: 'desc' });
  const [previewFileId, setPreviewFileId] = useState(null);
  const previewTrigger = useRef(null);
  const collectionsById = new Map(collections.map((collection) => [collection.id, collection]));
  const previewFile = files.find((file) => file.id === previewFileId);
  const statusFiles = status === 'all' ? files : files.filter((file) => getKnowledgeFileStatus(file) === status);
  const pageInfo = getLocalAccountFilesPage(statusFiles, {
    page, size: pageSize, sortBy, direction, q: search, documentType: type === 'all' ? undefined : type,
  });
  const hasFilters = status !== 'all' || !!search.trim() || type !== 'all';
  useEffect(() => { setPage(pageInfo.page); }, [pageInfo.page]);

  const clearFilters = () => { setStatus('all'); setSearch(''); setType('all'); setPage(0); };
  const changeSort = (nextSortBy) => {
    setSort({
      sortBy: nextSortBy,
      direction: sortBy === nextSortBy ? (direction === 'asc' ? 'desc' : 'asc') : nextSortBy === 'createdAt' ? 'desc' : 'asc',
    });
    setPage(0);
  };
  const openPreview = (file, trigger) => {
    previewTrigger.current = trigger;
    setPreviewFileId(file.id);
  };

  return (
    <section aria-labelledby={headingId} className="mt-9">
      <Card className="overflow-hidden">
        <div className="space-y-5 border-b border-border p-4 sm:p-5">
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
            <div>
              <h2 id={headingId} className="text-lg font-semibold text-foreground">Documents</h2>
            </div>
            <div className="flex w-full gap-2 lg:w-auto">
              <div className="relative min-w-0 flex-1 lg:w-60">
                <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input type="search" aria-label="Search files" placeholder="Search by file name…" value={search}
                  onChange={(event) => { setSearch(event.target.value); setPage(0); }} className="h-10 bg-background pl-9" />
              </div>
              <DropdownMenu>
                <DropdownMenuTrigger asChild><Button type="button" variant="outline" className="shrink-0 gap-2 px-3 text-sm"><Filter aria-hidden="true" className="h-4 w-4" />{type === 'all' ? 'Filter' : knowledgeFileTypes[type]}</Button></DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuLabel>File type</DropdownMenuLabel>
                  <DropdownMenuRadioGroup value={type} onValueChange={(value) => { setType(value); setPage(0); }}>
                    {[['all', 'All types'], ...Object.entries(knowledgeFileTypes)].map(([value, label]) => <DropdownMenuRadioItem key={value} value={value}>{label}</DropdownMenuRadioItem>)}
                  </DropdownMenuRadioGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
          <div role="group" aria-label="Filter files by status" className="flex flex-wrap gap-1 rounded-xl border border-border bg-muted/40 p-1">
            {statuses.map(({ id, label }) => {
              const count = files.filter((file) => id === 'all' || getKnowledgeFileStatus(file) === id).length;
              return <button key={id} type="button" aria-label={`${label} (${count})`} aria-pressed={status === id}
                onClick={() => { setStatus(id); setPage(0); }}
                className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${status === id ? 'bg-card text-primary shadow-sm ring-1 ring-border' : 'text-muted-foreground hover:bg-card/70 hover:text-foreground'}`}>
                {label}<span aria-hidden="true" className={`min-w-6 rounded-md px-1.5 py-0.5 text-center text-xs font-semibold ${status === id ? 'bg-primary/10 text-primary' : 'bg-background text-muted-foreground'}`}>{count}</span>
              </button>;
            })}
          </div>
        </div>
        <Table aria-label={tableLabel} className={`table-fixed text-left ${hideCollection ? 'min-w-[840px]' : 'min-w-[990px]'}`}>
          <colgroup>
            <col /><col className="w-[92px]" /><col className="w-[88px]" /><col className="w-[124px]" />
            {!hideCollection && <col className="w-[152px]" />}
            <col className="w-[192px]" /><col className="w-[184px]" />
          </colgroup>
          <TableHeader className="bg-muted/60">
            <TableRow className="hover:bg-transparent">
              {sortableColumns.map(([label, sortKey]) => <SortableFileHeader key={sortKey} label={label}
                sortKey={sortKey} sortBy={sortBy} direction={direction} onSort={changeSort} className={headerStyle} />)}
              {!hideCollection && <TableHead scope="col" className={headerStyle}>Collection</TableHead>}
              <TableHead scope="col" className={headerStyle}>Processing</TableHead>
              <TableHead scope="col" aria-label="Actions" className={`z-20 bg-muted ${headerStyle} ${actionsStyle}`} />
            </TableRow>
          </TableHeader>
          <TableBody>
            {pageInfo.items.map((file) => {
              const statusId = getKnowledgeFileStatus(file);
              const processing = statusId === 'uploaded' && file.documentType === 'DOCX' ? 'Stored · preview only' : processingLabels[statusId];
              const collection = collectionsById.get(file.groupId);
              const indexing = indexingFor(file);
              const supportsReading = canIndexKnowledgeFile(file);
              const readEnabled = supportsReading && (file.vectorization?.enabled === true || statusId !== 'uploaded');
              const canRetry = statusId === 'attention' && indexing.submit;
              const publication = publicationFor(file);
              const requestError = statusId === 'uploaded' || statusId === 'attention' ? indexing.error : publication.error || '';
              return <TableRow key={file.id} className="hover:bg-muted/40 focus-within:bg-muted/40">
                <th scope="row" className="px-4 py-4 align-middle font-medium">
                  <div className="flex min-w-0 items-center gap-3">
                    <FileText aria-hidden="true" className="h-4 w-4 shrink-0 text-app-iris" />
                    <button type="button" aria-label={`View details for ${file.name}`} title={file.name}
                      className="min-w-0 truncate rounded-sm text-left underline-offset-4 hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      onClick={(event) => openPreview(file, event.currentTarget)}>{file.name}</button>
                  </div>
                </th>
                <TableCell className="whitespace-nowrap text-muted-foreground">{file.documentType === 'MARKDOWN' ? 'Markdown' : file.documentType || '—'}</TableCell>
                <TableCell className="whitespace-nowrap text-muted-foreground">{formatFileSize(file.sizeBytes) || '—'}</TableCell>
                <TableCell className="whitespace-nowrap text-muted-foreground"><time dateTime={file.createdAt || undefined}>{formatKnowledgeFileDate(file.createdAt)}</time></TableCell>
                {!hideCollection && <TableCell className="truncate text-muted-foreground" title={collection?.name}>{collection?.name || '—'}</TableCell>}
                <TableCell><WorkspaceBadge tone={knowledgeFileStatuses[statusId].tone} className="px-2.5 py-1 text-xs">{processing}</WorkspaceBadge></TableCell>
                <TableCell className={`z-10 bg-card py-3 ${actionsStyle}`}>
                  <div className="grid grid-cols-[minmax(0,1fr)_32px_32px] items-start gap-1.5">
                    <div className="min-w-0 space-y-1.5 pt-1.5">
                      <div className="flex items-center gap-1">
                        <FileReadSwitch name={file.name} supported={supportsReading} enabled={readEnabled}
                          busy={indexing.pending} onRead={indexing.submit} />
                        {indexing.pending && <Loader2 role="status" aria-label="Starting indexing" className="h-3 w-3 shrink-0 animate-spin text-muted-foreground" />}
                      </div>
                      {statusId === 'ready' && <div className="flex items-center gap-1">
                        <FileChatbotSwitch name={file.name} available={!!file.vectorization?.documentId}
                          enabled={file.vectorization?.published === true} busy={publication.pending}
                          onChange={publication.submit} />
                        {publication.pending && <Loader2 role="status" aria-label="Updating chatbot access" className="h-3 w-3 shrink-0 animate-spin text-muted-foreground" />}
                      </div>}
                      {canRetry && <button type="button" aria-label={`Retry indexing ${file.name}`} disabled={indexing.pending}
                        onClick={indexing.submit} className="block rounded-sm text-left text-xs font-medium text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50">
                        Retry indexing
                      </button>}
                    </div>
                    <Button type="button" variant="appOutline" size="icon" className="h-8 w-8" title="Preview file"
                      aria-label={`Preview ${file.name}`} onClick={(event) => openPreview(file, event.currentTarget)}>
                      <BookOpen aria-hidden="true" className="h-4 w-4" />
                    </Button>
                    {file.canDelete === true && <Button type="button" variant="ghost" size="icon"
                      className="h-8 w-8 text-destructive hover:text-destructive"
                      aria-label={`Delete ${file.name}`} title={`Delete ${file.name}`}
                      onClick={(event) => onDeleteFile(file, event.currentTarget)}>
                      <Trash2 aria-hidden="true" className="h-4 w-4" />
                    </Button>}
                  </div>
                  {requestError && <p role="alert" className="mt-2 break-words text-xs text-destructive">{requestError}</p>}
                </TableCell>
              </TableRow>;
            })}
            {!pageInfo.items.length && <TableRow><TableCell colSpan={hideCollection ? 6 : 7} className="px-5 py-10 text-center">
              <p className="font-semibold">{hasFilters ? 'No files found' : 'No documents yet'}</p>
              {hasFilters && <Button type="button" variant="outline" size="sm" className="mt-4" onClick={clearFilters}>Clear file filters</Button>}
            </TableCell></TableRow>}
          </TableBody>
        </Table>
        <AccountFileTablePagination pageInfo={pageInfo} pageSize={pageSize} onPageChange={setPage}
          onPageSizeChange={(size) => { setPageSize(size); setPage(0); }}>
          {hasFilters && pageInfo.totalItems > 0 && <button type="button" className="rounded-sm text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={clearFilters}>Clear filters</button>}
        </AccountFileTablePagination>
      </Card>
      {previewFile && <KnowledgeDocumentPreviewDialog accountId={accountId} file={previewFile}
        collection={collectionsById.get(previewFile.groupId)} indexing={indexingFor(previewFile)} onDeleteFile={onDeleteFile} open
        onOpenChange={(open) => { if (!open) setPreviewFileId(null); }}
        onCloseAutoFocus={(event) => { event.preventDefault(); previewTrigger.current?.focus(); }} />}
    </section>
  );
}
