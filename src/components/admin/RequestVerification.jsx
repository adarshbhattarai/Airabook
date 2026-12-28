import React from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { NativeSelect } from '@/components/ui/native-select';
import { formatDate, formatStatus } from '@/lib/enterpriseRequests';

const REASONS = {
  PASSED: ['MANUAL_REVIEW_COMPLETED', 'BUSINESS_DETAILS_CONFIRMED', 'DOMAIN_CONFIRMED'],
  FAILED: ['INSUFFICIENT_INFORMATION', 'BUSINESS_DETAILS_INVALID', 'DOMAIN_NOT_CONFIRMED'],
};

/** The latest verification results, and recording a new one while the request is open. */
const RequestVerification = ({ review, reviewable }) => {
  const { verification, action } = review;
  const busy = Boolean(action);
  return (
    <section className="border-t border-border pt-5" aria-label="Business verification">
      <h3 className="text-body font-semibold text-foreground">Business verification</h3>
      <p className="mt-0.5 text-control text-muted-foreground">
        {verification.requiredForApproval ? 'A passed verification is required before approval.' : 'Verification is optional under the current review policy.'}
      </p>
      {verification.items?.slice(0, 3).map((item) => (
        <p key={item.id} className="mt-2 text-control text-foreground">{formatStatus(item.outcome)} · {formatStatus(item.reasonCode)} · {formatDate(`${item.createdAt}Z`)}</p>
      ))}
      {reviewable && (
        <div className="mt-4 flex flex-wrap items-end gap-3">
          <label className="text-small text-muted-foreground">Outcome
            <NativeSelect aria-label="Verification outcome" value={review.verificationOutcome} disabled={busy} className="mt-1 w-auto max-w-full"
              onChange={(event) => review.changeVerificationOutcome(event.target.value)}>
              <option value="PASSED">Passed</option><option value="FAILED">Failed</option>
            </NativeSelect>
          </label>
          <label className="text-small text-muted-foreground">Reason
            <NativeSelect aria-label="Verification reason" value={review.verificationReason} disabled={busy} className="mt-1 w-auto max-w-full"
              onChange={(event) => review.setVerificationReason(event.target.value)}>
              {REASONS[review.verificationOutcome === 'PASSED' ? 'PASSED' : 'FAILED'].map((reason) => <option key={reason} value={reason}>{formatStatus(reason)}</option>)}
            </NativeSelect>
          </label>
          <Button variant="outline" onClick={review.verifyRequest} disabled={busy}>
            {action === 'verify' && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Record verification
          </Button>
        </div>
      )}
    </section>
  );
};

export default RequestVerification;
