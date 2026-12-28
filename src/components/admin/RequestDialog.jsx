import React from 'react';
import { ExternalLink, Loader2, X } from 'lucide-react';
import RequestDecision from '@/components/admin/RequestDecision';
import RequestVerification from '@/components/admin/RequestVerification';
import { StatusBadge } from '@/components/admin/RequestQueue';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { WorkspaceNotice } from '@/components/workspace/WorkspaceUI';
import { REVIEWABLE_STATUSES, formatDate } from '@/lib/enterpriseRequests';

const Detail = ({ label, value, secondary }) => (
  <div className="min-w-0">
    <dt className="text-small text-muted-foreground">{label}</dt>
    <dd className="mt-0.5 text-control font-medium text-foreground [overflow-wrap:anywhere]">{value || '—'}</dd>
    {secondary && <dd className="break-all text-control text-muted-foreground">{secondary}</dd>}
  </div>
);

const LongText = ({ title, children }) => (
  <section>
    <h3 className="text-small text-muted-foreground">{title}</h3>
    <p className="mt-1 whitespace-pre-wrap text-control leading-6 text-foreground [overflow-wrap:anywhere]">{children}</p>
  </section>
);

const RequestDetails = ({ request }) => (
  <>
    <dl className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
      <Detail label="Requester" value={request.requesterDisplayName || 'Name not provided'} secondary={request.requesterEmail} />
      <Detail label="Organization contact" value={request.contactPersonName} secondary={request.contactEmail} />
      <Detail label="Country" value={request.country} secondary={request.website} />
      <Detail label="Submitted" value={formatDate(request.submittedAt)} secondary={request.phone ? `Phone ${request.phone}` : null} />
    </dl>
    {request.businessDescription && <LongText title="Organization overview">{request.businessDescription}</LongText>}
    {request.decisionReason && <LongText title="Decision notes">{request.decisionReason}</LongText>}
  </>
);

/** One company request: who asked, its business verification, and the decision. */
const RequestDialog = ({ review }) => {
  const { request, error, verification } = review;
  const reviewable = REVIEWABLE_STATUSES.has(request?.status);
  return (
    <Dialog open={Boolean(request)} onOpenChange={review.onOpenChange}>
      <DialogContent className="!max-w-2xl min-w-0 max-h-[92vh] overflow-y-auto rounded-2xl border border-border bg-card text-card-foreground shadow-appFloating [overflow-wrap:anywhere]">
        {request && (
          <>
            <DialogHeader className="border-b border-border px-5 py-5 pr-14 text-left sm:px-7 sm:pr-16">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                <DialogTitle className="min-w-0 text-title text-foreground">{request.proposedAccountName}</DialogTitle>
                <StatusBadge status={request.status} />
              </div>
              <DialogDescription className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-control text-muted-foreground">
                <span>{request.requestedSlug}.airabook.com</span>
                {request.website && (
                  <>
                    <span aria-hidden="true">·</span>
                    <a className="inline-flex items-center gap-1 text-foreground underline underline-offset-2" href={request.website} target="_blank" rel="noreferrer">
                      Organization website<ExternalLink aria-hidden="true" className="h-3 w-3" />
                    </a>
                  </>
                )}
              </DialogDescription>
            </DialogHeader>
            <DialogClose
              aria-label="Close"
              disabled={Boolean(review.action)}
              className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-control text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
            >
              <X aria-hidden="true" className="h-4 w-4" />
            </DialogClose>

            {review.loading ? (
              <div className="flex items-center justify-center px-6 py-16 text-control text-muted-foreground">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />Loading request details
              </div>
            ) : (
              <div className="space-y-6 px-5 py-6 sm:px-7">
                <RequestDetails request={request} />
                {error && (
                  <WorkspaceNotice role="alert" tone="danger">
                    {error}
                    {!verification && <button type="button" onClick={review.reload} className="ml-2 underline">Reload details</button>}
                  </WorkspaceNotice>
                )}
                {verification && <RequestVerification review={review} reviewable={reviewable} />}
                {reviewable
                  ? <RequestDecision review={review} />
                  : <p className="border-t border-border pt-4 text-control text-muted-foreground">This request already has a final decision and cannot be changed.</p>}
              </div>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default RequestDialog;
