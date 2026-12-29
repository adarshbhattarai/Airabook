import React from 'react';
import { useNavigate } from 'react-router-dom';
import SettingsSection from '@/components/settings/SettingsSection';
import { Button } from '@/components/ui/button';

const Value = ({ children }) => <span className="font-medium text-foreground">{children}</span>;

const BillingSection = ({ billing }) => {
  const navigate = useNavigate();
  const { action } = billing;
  return (
    <SettingsSection title="Billing">
      <div className="flex flex-wrap items-start justify-between gap-5">
        <div className="min-w-0 flex-1 basis-72 space-y-1 text-control text-muted-foreground">
          <p className="text-body font-semibold text-foreground">{billing.planLabel}</p>
          <p>
            {billing.hasVoiceAccess
              ? 'Pro voice features are active on your account.'
              : 'Upgrade to Creator, Pro, or Premium to unlock voice and more monthly credits.'}
          </p>
          <p>
            Billing state: <Value>{billing.planState}</Value>
            {billing.endDate ? ` · ${billing.cancels ? 'Ends' : 'Renews'} ${billing.endDate}` : ''}
          </p>
          <p>
            Credits: <Value>{billing.creditBalance.toLocaleString()}</Value>
            {billing.includedCreditsMonthly ? ` · ${billing.includedCreditsMonthly.toLocaleString()} included monthly` : ''}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {billing.hasVoiceAccess ? (
            <Button type="button" variant="outline" onClick={billing.manage} disabled={action !== '' && action !== 'portal'}>
              {action === 'portal' ? 'Opening...' : 'Manage subscription'}
            </Button>
          ) : (
            <Button type="button" variant="outline" onClick={() => navigate('/billing')}>Open billing</Button>
          )}
          {billing.canRefresh && (
            <Button type="button" variant="ghost" onClick={billing.refresh} disabled={action !== '' && action !== 'refresh'}>
              {action === 'refresh' ? 'Refreshing...' : 'Refresh billing'}
            </Button>
          )}
        </div>
      </div>
    </SettingsSection>
  );
};

export default BillingSection;
