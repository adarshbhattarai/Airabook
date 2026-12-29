import React, { useId } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { TableHead } from '@/components/ui/table';

const pageSizes = [10, 25, 50, 100];
export const SMALLEST_PAGE_SIZE = pageSizes[0];

/** The arrow shows on the sorted column; the others show theirs on hover or keyboard focus. */
export function SortableFileHeader({ label, sortKey, sortBy, direction, onSort, className }) {
  const active = sortBy === sortKey;
  const Icon = active ? (direction === 'asc' ? ArrowUp : ArrowDown) : ArrowUpDown;
  const ariaSort = active ? (direction === 'asc' ? 'ascending' : 'descending') : 'none';
  return <TableHead scope="col" aria-sort={ariaSort} className={className}>
    <button
      type="button"
      onClick={() => onSort(sortKey)}
      aria-label={active ? `Sort by ${label}, ${ariaSort}` : `Sort by ${label}`}
      className="group/sort inline-flex items-center gap-1.5 rounded-sm text-left hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {label}<Icon className={`h-3.5 w-3.5 shrink-0 ${active ? '' : 'opacity-0 transition-opacity group-hover/sort:opacity-100 group-focus-visible/sort:opacity-100'}`} aria-hidden="true" />
    </button>
  </TableHead>;
}

export function AccountFileTablePagination({ pageInfo, pageSize, onPageChange, onPageSizeChange, loading = false, children }) {
  const id = useId();
  const { page, size, totalItems, totalPages, hasPrevious, hasNext } = pageInfo;
  const first = totalItems ? page * size + 1 : 0;
  const last = Math.min((page + 1) * size, totalItems);
  return <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-3 py-2.5">
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <p role="status" className="text-small text-muted-foreground">Showing {totalItems ? `${first}–${last}` : '0'} of {totalItems}</p>
      {children}
    </div>
    <div role="group" aria-label="File list pagination" className="flex flex-wrap items-center gap-2">
      <label htmlFor={id} className="text-small text-muted-foreground">Rows</label>
      <select id={id} value={pageSize} onChange={(event) => onPageSizeChange(Number(event.target.value))}
        className="h-control-sm rounded-control border border-border bg-background px-2 text-control text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        {pageSizes.map((value) => <option key={value} value={value}>{value}</option>)}
      </select>
      <Button type="button" variant="outline" size="sm" disabled={!hasPrevious || loading}
        onClick={() => onPageChange(page - 1)} aria-label="Previous page"><ChevronLeft aria-hidden="true" className="h-4 w-4" /></Button>
      <span className="min-w-[88px] text-center text-small text-muted-foreground">Page {totalPages ? page + 1 : 0} of {totalPages}</span>
      <Button type="button" variant="outline" size="sm" disabled={!hasNext || loading}
        onClick={() => onPageChange(page + 1)} aria-label="Next page"><ChevronRight aria-hidden="true" className="h-4 w-4" /></Button>
    </div>
  </div>;
}
