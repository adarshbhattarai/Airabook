import React from 'react';
import { FileText } from 'lucide-react';
import StatusDot from '@/components/app/StatusDot';
import { formatDate, getFileLocation, getProcessingStatus, getProcessingTone, vectorEnabled, vectorStatus } from '@/components/files/accountFileDisplay';
import { AccountFileTablePagination, SortableFileHeader } from '@/components/files/AccountFileTableControls';
import FileBookIndicator from '@/components/files/FileBookIndicator';
import FileRowActions from '@/components/files/FileRowActions';
import { Card } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, listCellClass, listHeadClass } from '@/components/ui/table';
import { linkedBooks } from '@/lib/fileBooks';
import { formatFileSize } from '@/services/accountFilesService';

/** The files of the current page with their sorting, actions and pager. `reading` comes from `useFileReading`. */
export default function AccountFilesTable({
  files, accessibleBooks, sortBy, direction, onSort, pageInfo, pageSize, loading, onPageChange, onPageSizeChange,
  reading, onOpen, onCreateBook, onDelete,
}) {
  const { startVectorize, vectorizingIds, vectorErrors } = reading;
  return (
    <Card className="overflow-hidden">
      <Table className="min-w-[1110px] table-fixed text-left">
        <caption className="sr-only">Uploaded files and their metadata</caption>
        <colgroup>
          <col /><col className="w-[122px]" /><col className="w-[84px]" />
          <col className="w-[128px]" /><col className="w-[112px]" /><col className="w-[226px]" /><col className="w-[186px] sm:w-[204px]" />
        </colgroup>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <SortableFileHeader label="File" sortKey="name" sortBy={sortBy} direction={direction} onSort={onSort} className={listHeadClass} />
            <SortableFileHeader label="Type" sortKey="documentType" sortBy={sortBy} direction={direction} onSort={onSort} className={listHeadClass} />
            <SortableFileHeader label="Size" sortKey="sizeBytes" sortBy={sortBy} direction={direction} onSort={onSort} className={listHeadClass} />
            <SortableFileHeader label="Uploaded" sortKey="createdAt" sortBy={sortBy} direction={direction} onSort={onSort} className={listHeadClass} />
            <TableHead className={listHeadClass}>Location</TableHead>
            <TableHead className={listHeadClass}>Processing</TableHead>
            <TableHead className={`sticky right-0 z-20 border-l border-border bg-card ${listHeadClass}`}><span className="sr-only">File actions</span></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {files.map((file) => <TableRow key={file.id} className="group hover:bg-accent focus-within:bg-accent">
            <TableCell className={`max-w-0 ${listCellClass}`}>
              <div className="flex min-w-0 items-center gap-2.5">
                <FileText className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <button type="button" onClick={() => onOpen(file)} title={`Read ${file.name}`} aria-label={`Open ${file.documentType || 'document'} ${file.name}`} className="truncate rounded-sm text-left font-medium text-foreground underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{file.name}</button>
                <FileBookIndicator books={linkedBooks(file, accessibleBooks)} fileName={file.name} />
              </div>
            </TableCell>
            <TableCell className={`truncate text-muted-foreground ${listCellClass}`}>{file.documentType || file.mimeType || 'File'}</TableCell>
            <TableCell className={`whitespace-nowrap text-muted-foreground ${listCellClass}`}>{formatFileSize(file.sizeBytes) || '—'}</TableCell>
            <TableCell className={`whitespace-nowrap text-muted-foreground ${listCellClass}`}>{formatDate(file.createdAt)}</TableCell>
            <TableCell className={`truncate text-muted-foreground ${listCellClass}`} title={getFileLocation(file)}>{getFileLocation(file)}</TableCell>
            <TableCell className={listCellClass}>
              <StatusDot tone={getProcessingTone(file)} title={getProcessingStatus(file)}><span className="truncate">{getProcessingStatus(file)}</span></StatusDot>
            </TableCell>
            <TableCell className={`sticky right-0 z-10 border-l border-border bg-card transition-colors group-focus-within:bg-accent group-hover:bg-accent ${listCellClass}`} data-testid="file-actions">
              <FileRowActions file={file} enabled={vectorEnabled(file)} busy={vectorizingIds.includes(file.id)} failed={vectorStatus(file) === 'FAILED'} error={vectorErrors[file.id]}
                onRead={() => void startVectorize(file)} onCreateBook={() => onCreateBook(file)} onDelete={() => onDelete(file)} />
            </TableCell>
          </TableRow>)}
        </TableBody>
      </Table>
      <AccountFileTablePagination pageInfo={pageInfo} pageSize={pageSize} loading={loading}
        onPageChange={onPageChange} onPageSizeChange={onPageSizeChange} />
    </Card>
  );
}
