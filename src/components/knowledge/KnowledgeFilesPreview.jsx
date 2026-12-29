import React, { useEffect, useId, useRef, useState } from 'react';
import { Eye, FileText, Filter, Loader2, Search, Trash2 } from 'lucide-react';
import StatusDot from '@/components/app/StatusDot';
import { AccountFileTablePagination, SMALLEST_PAGE_SIZE, SortableFileHeader } from '@/components/files/AccountFileTableControls';
import FileReadSwitch from '@/components/files/FileReadSwitch';
import FileChatbotSwitch from '@/components/files/FileChatbotSwitch';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, listCellClass, listHeadClass } from '@/components/ui/table';
import { pillTabClass } from '@/components/ui/tabs';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuLabel, DropdownMenuRadioGroup,
  DropdownMenuRadioItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { KnowledgeDocumentPreviewDialog } from '@/components/knowledge/KnowledgeDocumentDialog';
import { canIndexKnowledgeFile, formatKnowledgeFileDate, getKnowledgeFileStatus, knowledgeFileStatuses, knowledgeFileTypes } from '@/components/knowledge/knowledgeFileDisplay';
import { formatFileSize, getLocalAccountFilesPage } from '@/services/accountFilesService';

const statuses = [
  { id: 'all', label: 'All' },
  { id: 'ready', ...knowledgeFileStatuses.ready },
  { id: 'processing', ...knowledgeFileStatuses.processing },
  { id: 'attention', ...knowledgeFileStatuses.attention },
  { id: 'uploaded', ...knowledgeFileStatuses.uploaded },
];
// The actions stay in view when the card is too narrow for the table; only then do they need a dividing line.
// It is a shadow because a collapsed table border scrolls away from a sticky cell.
const pinnedClass = 'sticky right-0 [@container_(max-width:779px)]:shadow-[-1px_0_0_hsl(var(--border))]';
const widePinnedClass = 'sticky right-0 [@container_(max-width:959px)]:shadow-[-1px_0_0_hsl(var(--border))]';
const mutedCell = `whitespace-nowrap text-muted-foreground ${listCellClass}`;

const noPublication = () => ({});

export default function KnowledgeFilesPreview({ accountId, files, collections, indexingFor, publicationFor = noPublication, onDeleteFile,
  tableLabel = 'Knowledge Base documents', hideCollection = false }) {
  const headingId = useId();
  // The Collection column needs a wider table, so file names keep about 240px.
  const pinned = hideCollection ? pinnedClass : widePinnedClass;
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
      <h2 id={headingId} className="mb-3 text-section text-foreground">Documents</h2>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Filter files by status" className="flex flex-wrap gap-1">
          {statuses.map(({ id, label }) => {
            const count = files.filter((file) => id === 'all' || getKnowledgeFileStatus(file) === id).length;
            return <button key={id} type="button" aria-label={`${label} (${count})`} aria-pressed={status === id}
              onClick={() => { setStatus(id); setPage(0); }} className={pillTabClass(status === id)}>
              {label}<span aria-hidden="true" className="font-normal text-muted-foreground">{count}</span>
            </button>;
          })}
        </div>
        <div className="flex w-full gap-2 sm:w-auto">
          <div className="relative min-w-0 flex-1 sm:w-[245px] sm:flex-none">
            <Search aria-hidden="true" className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input type="search" aria-label="Search files" placeholder="Search files" value={search}
              onChange={(event) => { setSearch(event.target.value); setPage(0); }} className="pl-8" />
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button type="button" variant="outline" className="shrink-0 gap-1.5"><Filter aria-hidden="true" className="h-4 w-4" />{type === 'all' ? 'Filter' : knowledgeFileTypes[type]}</Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>File type</DropdownMenuLabel>
              <DropdownMenuRadioGroup value={type} onValueChange={(value) => { setType(value); setPage(0); }}>
                {[['all', 'All types'], ...Object.entries(knowledgeFileTypes)].map(([value, label]) => <DropdownMenuRadioItem key={value} value={value}>{label}</DropdownMenuRadioItem>)}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      <Card className="overflow-hidden [container-type:inline-size]">
        <Table aria-label={tableLabel} className={`table-fixed text-left ${hideCollection ? 'min-w-[780px]' : 'min-w-[960px]'}`}>
          <colgroup>
            <col />{!hideCollection && <col className="w-[178px]" />}
            <col className="w-[84px]" /><col className="w-[116px]" /><col className="w-[112px]" />
            <col className="w-[72px]" /><col className="w-[78px]" /><col className="w-[78px]" />
          </colgroup>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <SortableFileHeader label="Name" sortKey="name" sortBy={sortBy} direction={direction} onSort={changeSort} className={listHeadClass} />
              {!hideCollection && <TableHead scope="col" className={listHeadClass}>Collection</TableHead>}
              <SortableFileHeader label="Size" sortKey="sizeBytes" sortBy={sortBy} direction={direction} onSort={changeSort} className={listHeadClass} />
              <SortableFileHeader label="Uploaded" sortKey="createdAt" sortBy={sortBy} direction={direction} onSort={changeSort} className={listHeadClass} />
              <TableHead scope="col" className={listHeadClass}>Status</TableHead>
              <TableHead scope="col" className={listHeadClass}>Read</TableHead>
              <TableHead scope="col" className={listHeadClass}>Chatbot</TableHead>
              <TableHead scope="col" aria-label="Actions" className={`z-20 bg-card ${listHeadClass} ${pinned}`} />
            </TableRow>
          </TableHeader>
          <TableBody>
            {pageInfo.items.map((file) => {
              const statusId = getKnowledgeFileStatus(file);
              const status = knowledgeFileStatuses[statusId];
              const collection = collectionsById.get(file.groupId);
              const indexing = indexingFor(file);
              const supportsReading = canIndexKnowledgeFile(file);
              const readEnabled = supportsReading && (file.vectorization?.enabled === true || statusId !== 'uploaded');
              const failed = statusId === 'attention';
              const publication = publicationFor(file);
              const requestError = statusId === 'uploaded' || failed ? indexing.error : publication.error || '';
              return <TableRow key={file.id} className="group hover:bg-accent focus-within:bg-accent">
                <th scope="row" className={`max-w-0 align-middle font-medium ${listCellClass}`}>
                  <div className="flex min-w-0 items-center gap-2.5">
                    <FileText aria-hidden="true" className="h-4 w-4 shrink-0 text-muted-foreground" />
                    <button type="button" aria-label={`View details for ${file.name}`} title={file.name}
                      className="min-w-0 truncate rounded-sm text-left underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      onClick={(event) => openPreview(file, event.currentTarget)}>{file.name}</button>
                  </div>
                  {(requestError || failed) && <p className="ml-[26px] mt-0.5 text-small font-normal text-muted-foreground">
                    <span role={requestError ? 'alert' : undefined} className="break-words">{requestError || 'This file couldn’t be read.'}</span>{' '}
                    {failed && indexing.submit && <button type="button" aria-label={`Try again: read ${file.name}`} disabled={indexing.pending}
                      onClick={indexing.submit} className="whitespace-nowrap rounded-sm font-medium text-foreground underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50">
                      Try again
                    </button>}
                  </p>}
                </th>
                {!hideCollection && <TableCell className={`${mutedCell} truncate`} title={collection?.name}>{collection?.name || '—'}</TableCell>}
                <TableCell className={mutedCell}>{formatFileSize(file.sizeBytes) || '—'}</TableCell>
                <TableCell className={`${mutedCell} truncate`}><time dateTime={file.createdAt || undefined}>{formatKnowledgeFileDate(file.createdAt)}</time></TableCell>
                <TableCell className={`whitespace-nowrap ${listCellClass}`}><StatusDot tone={status.tone} title={status.description} className="align-middle">{status.label}</StatusDot></TableCell>
                <TableCell className={listCellClass}>
                  <div className="flex items-center gap-1">
                    <FileReadSwitch hideLabel name={file.name} supported={supportsReading} enabled={readEnabled} busy={indexing.pending} onRead={indexing.submit} />
                    {indexing.pending && <Loader2 role="status" aria-label="Starting indexing" className="h-3 w-3 shrink-0 animate-spin text-muted-foreground" />}
                  </div>
                </TableCell>
                <TableCell className={listCellClass}>
                  <div className="flex items-center gap-1">
                    <FileChatbotSwitch hideLabel name={file.name} available={statusId === 'ready' && !!file.vectorization?.documentId}
                      enabled={file.vectorization?.published === true} busy={publication.pending} onChange={publication.submit} />
                    {publication.pending && <Loader2 role="status" aria-label="Updating chatbot access" className="h-3 w-3 shrink-0 animate-spin text-muted-foreground" />}
                  </div>
                </TableCell>
                <TableCell className={`z-10 bg-card transition-colors group-focus-within:bg-accent group-hover:bg-accent ${listCellClass} ${pinned} px-2`} data-testid="knowledge-file-actions">
                  <div className="grid grid-cols-[29px_29px] items-center gap-1">
                    <Button type="button" variant="ghost" size="icon" className="h-control-sm w-control-sm text-muted-foreground" title="Preview file"
                      aria-label={`Preview ${file.name}`} onClick={(event) => openPreview(file, event.currentTarget)}>
                      <Eye aria-hidden="true" className="h-4 w-4" />
                    </Button>
                    {file.canDelete === true && <Button type="button" variant="ghost" size="icon"
                      className="h-control-sm w-control-sm text-muted-foreground hover:text-destructive"
                      aria-label={`Delete ${file.name}`} title={`Delete ${file.name}`}
                      onClick={(event) => onDeleteFile(file, event.currentTarget)}>
                      <Trash2 aria-hidden="true" className="h-4 w-4" />
                    </Button>}
                  </div>
                </TableCell>
              </TableRow>;
            })}
            {!pageInfo.items.length && <TableRow><TableCell colSpan={hideCollection ? 7 : 8} className="px-5 py-10 text-center">
              <p className="text-control font-medium">{hasFilters ? 'No files found' : 'No documents yet'}</p>
              {hasFilters && <Button type="button" variant="outline" size="sm" className="mt-4" onClick={clearFilters}>Clear file filters</Button>}
            </TableCell></TableRow>}
          </TableBody>
        </Table>
        {/* A list that fits the smallest page has nothing to page through. */}
        {(hasFilters || pageInfo.totalItems > SMALLEST_PAGE_SIZE) && <AccountFileTablePagination pageInfo={pageInfo} pageSize={pageSize} onPageChange={setPage}
          onPageSizeChange={(size) => { setPageSize(size); setPage(0); }}>
          {hasFilters && pageInfo.totalItems > 0 && <button type="button" className="rounded-sm text-control font-medium text-foreground underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={clearFilters}>Clear filters</button>}
        </AccountFileTablePagination>}
      </Card>
      {previewFile && <KnowledgeDocumentPreviewDialog accountId={accountId} file={previewFile}
        collection={collectionsById.get(previewFile.groupId)} indexing={indexingFor(previewFile)} onDeleteFile={onDeleteFile} open
        onOpenChange={(open) => { if (!open) setPreviewFileId(null); }}
        onCloseAutoFocus={(event) => { event.preventDefault(); previewTrigger.current?.focus(); }} />}
    </section>
  );
}
