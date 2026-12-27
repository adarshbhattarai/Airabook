import React from 'react';
import { RefreshCw } from 'lucide-react';
import { Spinner } from '@/components/billing/PlanCard';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

/** The account's plan and credits, with the portal and refresh buttons. */
const CurrentPlan = ({ billing }) => {
  const { loadingAction } = billing;
  return (
    <Card as="section" aria-label="Current plan" className="flex flex-wrap items-center justify-between gap-x-10 gap-y-5 p-5">
      <div className="min-w-0 flex-1 basis-64">
        <p className="text-small text-muted-foreground">Current plan</p>
        <p className="mt-0.5 text-section text-foreground">{billing.planLabel}</p>
        <p className="mt-1 text-control text-muted-foreground">{billing.statusCopy}</p>
      </div>
      <div>
        <p className="text-body font-semibold text-foreground">{billing.creditBalance.toLocaleString()} credits remaining</p>
        <p className="mt-0.5 text-control text-muted-foreground">{billing.includedCreditsMonthly.toLocaleString()} included monthly credits</p>
        {billing.renewsOn && <p className="mt-0.5 text-control text-muted-foreground">Renews on {billing.renewsOn}</p>}
      </div>
      {(billing.showRefresh || billing.hasVoiceAccess || billing.hasTranslationAccess) && (
        <div className="flex flex-wrap gap-2">
          {billing.showRefresh && (
            <Button type="button" variant="outline" onClick={billing.refreshBilling} disabled={loadingAction !== '' && loadingAction !== 'refresh'}>
              {loadingAction === 'refresh' ? <Spinner /> : <RefreshCw aria-hidden="true" className="mr-2 h-4 w-4" />}
              Refresh billing
            </Button>
          )}
          {(billing.hasVoiceAccess || billing.hasTranslationAccess) && (
            <Button type="button" onClick={billing.openBillingPortal} disabled={loadingAction !== '' && loadingAction !== 'portal'}>
              {loadingAction === 'portal' && <Spinner />}
              Manage subscription
            </Button>
          )}
        </div>
      )}
    </Card>
  );
};

export default CurrentPlan;
