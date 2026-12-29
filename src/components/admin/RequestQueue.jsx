import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { LoadingRows, MessageRow, StackedCell, StackedRow, stackedHeadClass } from '@/components/admin/StackedTable';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { NativeSelect } from '@/components/ui/native-select';
import { Table, TableBody, TableHead, TableHeader, TableRow, listHeadClass } from '@/components/ui/table';
import { WorkspaceBadge, WorkspaceNotice } from '@/components/workspace/WorkspaceUI';
import { REVIEWABLE_STATUSES, STATUS_FILTERS, formatDate, formatStatus } from '@/lib/enterpriseRequests';
import { choiceClass } from '@/lib/movieClips';

export const StatusBadge = ({ status }) => <WorkspaceBadge status={status}>{formatStatus(status)}</WorkspaceBadge>;

const RequestRow = ({ request, onOpen }) => (
  <StackedRow>
    <StackedCell className="md:max-w-[280px]">
      <p className="truncate font-medium text-foreground max-md:text-body">{request.proposedAccountName}</p>
      <p className="truncate text-small text-muted-foreground">{request.requestedSlug}.airabook.com</p>
      <p className="text-small text-muted-foreground">{request.country}</p>
    </StackedCell>
    <StackedCell label="Requester" className="md:max-w-[240px]">
      <p className="text-foreground md:truncate">{request.requesterDisplayName || request.contactPersonName || 'Unknown requester'}</p>
      <p className="text-small text-muted-foreground md:truncate">{request.requesterEmail || request.contactEmail}</p>
    </StackedCell>
    <StackedCell label="Submitted" className="text-muted-foreground">{formatDate(request.submittedAt)}</StackedCell>
    <StackedCell label="Status"><StatusBadge status={request.status} /></StackedCell>
    <StackedCell className="text-right max-md:pt-2 max-md:text-left">
      <Button variant="outline" size="sm" onClick={onOpen}>{REVIEWABLE_STATUSES.has(request.status) ? 'Review' : 'View'}</Button>
    </StackedCell>
  </StackedRow>
);

/** How many requests wait in each state. Choosing one filters the queue. */
export const WaitingCounts = ({ queue }) => (
  <>
    <section aria-label="Requests awaiting review" className="grid grid-cols-3 gap-3">
      {[['SUBMITTED', 'Submitted', queue.counts.submitted], ['UNDER_REVIEW', 'Under review', queue.counts.underReview], ['VERIFIED', 'Verified', queue.counts.verified]]
        .map(([status, label, value]) => (
          <button key={status} type="button" aria-pressed={queue.status === status} onClick={() => queue.changeStatus(status)}
            className={`px-4 py-3 ${choiceClass(queue.status === status)}`}>
            <span className="block text-small text-muted-foreground">{label}</span>
            <span className="mt-0.5 block text-title text-foreground">{value.toLocaleString()}</span>
          </button>
        ))}
    </section>
    <p className="mt-2.5 text-small text-muted-foreground">Verified requests have passed business review and still need an approval decision.</p>
  </>
);

const RequestQueue = ({ queue, onOpen }) => {
  const { loading, error, requests, page, pageInfo, statusLabel } = queue;
  const label = statusLabel.toLowerCase();
  return (
    <Card as="section" className="mt-6 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-border px-4 py-3.5 md:px-5">
        <div>
          <h2 className="text-section text-foreground">Review queue</h2>
          <p className="mt-0.5 text-control text-muted-foreground">
            {loading ? 'Updating requests…' : `${Number(pageInfo.totalItems || 0).toLocaleString()} ${label}`}
            {queue.reviewableCount > 0 && <span className="ml-1.5">· {queue.reviewableCount} ready for a decision</span>}
          </p>
        </div>
        <label className="flex items-center gap-2 text-control text-muted-foreground">
          <span>Status</span>
          <NativeSelect value={queue.status} onChange={(event) => queue.changeStatus(event.target.value)} className="w-auto min-w-40">
            {STATUS_FILTERS.map((filter) => <option key={filter.value || 'all'} value={filter.value}>{filter.label}</option>)}
          </NativeSelect>
        </label>
      </div>

      {error && (
        <WorkspaceNotice role="alert" tone="danger" className="m-4 flex items-start gap-3">
          <span className="min-w-0 flex-1">{error}</span>
          <button type="button" onClick={queue.load} className="shrink-0 font-semibold underline underline-offset-2">Retry</button>
        </WorkspaceNotice>
      )}

      <Table className="max-md:block">
        <TableHeader className={stackedHeadClass}>
          <TableRow className="hover:bg-transparent">
            {['Organization', 'Requester', 'Submitted', 'Status'].map((title) => <TableHead key={title} className={`${listHeadClass} first:pl-5`}>{title}</TableHead>)}
            <TableHead className={`${listHeadClass} pr-5`}><span className="sr-only">Open</span></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody className="max-md:block">
          {loading ? <LoadingRows colSpan={5}>Loading request queue</LoadingRows>
            : error ? <MessageRow colSpan={5}>The request queue could not be loaded. Use Retry above to try again.</MessageRow>
              : requests.length === 0 ? (
                <MessageRow colSpan={5}>
                  <p className="text-body font-semibold text-foreground">No {label} requests</p>
                  <p className="mt-1">Try another status or refresh the queue.</p>
                </MessageRow>
              ) : requests.map((request) => <RequestRow key={request.id} request={request} onOpen={() => onOpen(request)} />)}
        </TableBody>
      </Table>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3 md:px-5">
        <p className="text-small text-muted-foreground">
          {loading ? 'Loading requests…' : error ? 'Queue unavailable' : pageInfo.totalItems ? `Page ${page + 1} of ${pageInfo.totalPages} · ${pageInfo.totalItems} requests` : 'No results'}
        </p>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" disabled={loading || page <= 0} onClick={() => queue.setPage((current) => Math.max(0, current - 1))}>
            <ChevronLeft aria-hidden="true" className="mr-1 h-4 w-4" />Previous
          </Button>
          <Button variant="outline" size="sm" disabled={loading || page + 1 >= (pageInfo.totalPages || 0)} onClick={() => queue.setPage((current) => current + 1)}>
            Next<ChevronRight aria-hidden="true" className="ml-1 h-4 w-4" />
          </Button>
        </div>
      </div>
    </Card>
  );
};

export default RequestQueue;
