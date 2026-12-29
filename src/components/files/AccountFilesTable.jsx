import React from 'react';
import { FileText, Loader2 } from 'lucide-react';
import StatusDot from '@/components/app/StatusDot';
import { formatDate, getFileLocation, getProcessingLabel, getProcessingStatus, getProcessingTone, vectorEnabled, vectorStatus } from '@/components/files/accountFileDisplay';
import { AccountFileTablePagination, SMALLEST_PAGE_SIZE, SortableFileHeader } from '@/components/files/AccountFileTableControls';
import FileBookIndicator from '@/components/files/FileBookIndicator';
import FileReadSwitch from '@/components/files/FileReadSwitch';
import FileRowActions from '@/components/files/FileRowActions';
import { canIndexKnowledgeFile } from '@/components/knowledge/knowledgeFileDisplay';
import { Card } from '@/components/ui/card';
import { LoadingRegion, Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, listCellClass, listHeadClass } from '@/components/ui/table';
import { linkedBooks } from '@/lib/fileBooks';
import { formatFileSize } from '@/services/accountFilesService';

// The actions stay in view when the card is too narrow for the table; only then do they need a dividing line.
// It is a shadow because a collapsed table border scrolls away from a sticky cell.
const pinnedClass = 'sticky right-0 [@container_(max-width:779px)]:shadow-[-1px_0_0_hsl(var(--border))]';
const mutedCell = `whitespace-nowrap text-muted-foreground ${listCellClass}`;

/** The files of the current page with their sorting, actions and pager. `reading` comes from `useFileReading`. */
export default function AccountFilesTable({
  files, accessibleBooks, sortBy, direction, onSort, pageInfo, pageSize, loading, onPageChange, onPageSizeChange,
  reading, onOpen, onCreateBook, onDelete,
}) {
  const { startVectorize, vectorizingIds, vectorErrors } = reading;
  return (
    <Card className="overflow-hidden [container-type:inline-size]">
      <Table className="min-w-[780px] table-fixed text-left">
        <caption className="sr-only">Uploaded files and their metadata</caption>
        <colgroup>
          <col /><col className="w-[124px]" /><col className="w-[88px]" /><col className="w-[122px]" />
          <col className="w-[116px]" /><col className="w-[64px]" /><col className="w-[86px]" />
        </colgroup>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <SortableFileHeader label="Name" sortKey="name" sortBy={sortBy} direction={direction} onSort={onSort} className={listHeadClass} />
            <TableHead scope="col" className={listHeadClass}>Location</TableHead>
            <SortableFileHeader label="Size" sortKey="sizeBytes" sortBy={sortBy} direction={direction} onSort={onSort} className={listHeadClass} />
            <SortableFileHeader label="Uploaded" sortKey="createdAt" sortBy={sortBy} direction={direction} onSort={onSort} className={listHeadClass} />
            <TableHead scope="col" className={listHeadClass}>Status</TableHead>
            <TableHead scope="col" className={listHeadClass}>Read</TableHead>
            <TableHead scope="col" className={`z-20 bg-card ${listHeadClass} ${pinnedClass}`}><span className="sr-only">File actions</span></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {files.map((file) => {
            const busy = vectorizingIds.includes(file.id);
            const error = vectorErrors[file.id];
            const failed = vectorStatus(file) === 'FAILED';
            const read = () => void startVectorize(file);
            return <TableRow key={file.id} className="group hover:bg-accent focus-within:bg-accent">
              <TableCell className={`max-w-0 ${listCellClass}`}>
                <div className="flex min-w-0 items-center gap-2.5">
                  <FileText className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  <button type="button" onClick={() => onOpen(file)} title={`Read ${file.name}`} aria-label={`Open ${file.documentType || 'document'} ${file.name}`} className="truncate rounded-sm text-left font-medium text-foreground underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{file.name}</button>
                  <FileBookIndicator books={linkedBooks(file, accessibleBooks)} fileName={file.name} />
                </div>
                {(error || failed) && <p className="ml-[26px] mt-0.5 text-small text-muted-foreground">
                  <span role={error ? 'alert' : undefined} className="break-words">{error || 'Aira couldn’t read this file.'}</span>{' '}
                  {failed && <button type="button" disabled={busy} onClick={read} aria-label={`Try again: read ${file.name}`}
                    className="whitespace-nowrap rounded-sm font-medium text-foreground underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50">Try again</button>}
                </p>}
              </TableCell>
              <TableCell className={`${mutedCell} truncate`} title={getFileLocation(file)}>{getFileLocation(file)}</TableCell>
              <TableCell className={mutedCell}>{formatFileSize(file.sizeBytes) || '—'}</TableCell>
              <TableCell className={`${mutedCell} truncate`}>{formatDate(file.createdAt)}</TableCell>
              <TableCell className={`whitespace-nowrap ${listCellClass}`}>
                <StatusDot className="align-middle" tone={getProcessingTone(file)} title={getProcessingStatus(file)}>{getProcessingLabel(file)}</StatusDot>
              </TableCell>
              <TableCell className={listCellClass}>
                {busy ? <Loader2 role="status" aria-label="Enabling AI reading" className="h-4 w-4 animate-spin text-muted-foreground" />
                  : <FileReadSwitch hideLabel name={file.name} supported={canIndexKnowledgeFile(file)} enabled={vectorEnabled(file)} onRead={read} />}
              </TableCell>
              <TableCell className={`z-10 bg-card transition-colors group-focus-within:bg-accent group-hover:bg-accent ${listCellClass} ${pinnedClass} px-2`} data-testid="file-actions">
                <FileRowActions file={file} onCreateBook={() => onCreateBook(file)} onDelete={() => onDelete(file)} />
              </TableCell>
            </TableRow>;
          })}
        </TableBody>
      </Table>
      {/* A list that fits the smallest page has nothing to page through. */}
      {pageInfo.totalItems > SMALLEST_PAGE_SIZE && <AccountFileTablePagination pageInfo={pageInfo} pageSize={pageSize} loading={loading}
        onPageChange={onPageChange} onPageSizeChange={onPageSizeChange} />}
    </Card>
  );
}

const nameWidths = ['w-[28%]', 'w-[22%]', 'w-[18%]', 'w-[25%]', 'w-[20%]', 'w-[24%]'];

/** Placeholder rows with the size of the real ones, so the list doesn't jump when it arrives. */
export const AccountFilesSkeleton = () => (
  <Card className="overflow-hidden">
    <LoadingRegion label="Loading files…" className="divide-y divide-border">
      {nameWidths.map((width) => <div key={width} className="flex h-[45px] items-center gap-6 px-3">
        <Skeleton className={`h-3.5 ${width}`} />
        <span className="flex-1" />
        <Skeleton className="h-3.5 w-[90px]" />
        <Skeleton className="h-3.5 w-[60px]" />
      </div>)}
    </LoadingRegion>
  </Card>
);
