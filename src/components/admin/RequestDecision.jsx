import React from 'react';
import { Loader2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';

const Spinner = () => <Loader2 aria-hidden="true" className="mr-2 h-4 w-4 animate-spin" />;
const actionsClass = 'mt-4 flex flex-col-reverse justify-end gap-2 sm:flex-row';

/** Approve with an optional note, or decline in a second step that needs a reason. */
const RequestDecision = ({ review }) => {
  const { action, verification } = review;
  const busy = Boolean(action);
  const approvalBlocked = !verification || (verification.requiredForApproval && verification.items?.[0]?.outcome !== 'PASSED');

  if (review.declineMode) {
    return (
      <section className="border-t border-border pt-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <label htmlFor="decline-reason" className="text-control font-medium text-foreground">Reason for declining</label>
            <p className="mt-0.5 text-control text-muted-foreground">This reason will be visible to the requester.</p>
          </div>
          <Button type="button" variant="ghost" size="icon" aria-label="Cancel decline" onClick={() => review.setDeclineMode(false)}>
            <X aria-hidden="true" className="h-4 w-4" />
          </Button>
        </div>
        <Textarea id="decline-reason" value={review.declineReason} onChange={(event) => review.setDeclineReason(event.target.value)} minLength={3} maxLength={2000} rows={3}
          placeholder="Explain what could not be verified or what needs to change" className="mt-3 resize-y max-sm:text-base" />
        <div className={actionsClass}>
          <Button variant="outline" onClick={() => review.setDeclineMode(false)} disabled={busy}>Back</Button>
          <Button variant="destructive" onClick={review.decline} disabled={busy || review.declineReason.trim().length < 3}>
            {action === 'decline' && <Spinner />}Confirm decline
          </Button>
        </div>
      </section>
    );
  }

  return (
    <section className="border-t border-border pt-5">
      <label htmlFor="approval-notes" className="text-control font-medium text-foreground">
        Approval note <span className="font-normal text-muted-foreground">(optional)</span>
      </label>
      <Textarea id="approval-notes" value={review.approvalNotes} onChange={(event) => review.setApprovalNotes(event.target.value)} maxLength={2000} rows={3}
        placeholder="Internal verification notes" className="mt-2 resize-y max-sm:text-base" />
      <div className={actionsClass}>
        <Button variant="outline" onClick={() => review.setDeclineMode(true)} disabled={busy} className="text-destructive hover:text-destructive">Decline request</Button>
        <Button onClick={review.approve} disabled={busy || approvalBlocked}>
          {action === 'approve' && <Spinner />}Approve Enterprise
        </Button>
      </div>
    </section>
  );
};

export default RequestDecision;
