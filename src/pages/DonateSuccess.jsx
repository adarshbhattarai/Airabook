import React from 'react';
import { Link } from 'react-router-dom';
import { BrandMark } from '@/components/auth/AuthPage';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import useBillingResult from '@/hooks/useBillingResult';

const EYEBROWS = { subscription: 'Billing update', credit_pack: 'Credits added' };
const Value = ({ children }) => <span className="font-medium text-foreground">{children}</span>;

const Result = ({ result }) => {
  if (result.flow === 'subscription') {
    return (
      <>
        <p className="text-title text-foreground">{result.planLabel}</p>
        <p>Billing state: <Value>{result.planState}</Value></p>
        <p>Credits available: <Value>{result.creditBalance.toLocaleString()}</Value></p>
        {result.stripeSessionId ? <p className="break-words text-small">Stripe session: {result.stripeSessionId}</p> : null}
      </>
    );
  }
  if (result.flow === 'credit_pack') {
    return (
      <>
        <p className="text-title text-foreground">{result.creditBalance.toLocaleString()} credits</p>
        <p>Balance after your latest top-up.</p>
      </>
    );
  }
  return (
    <>
      <p className="text-title text-foreground">{result.amount}</p>
      <p>Payment state: <Value>{result.paymentState}</Value></p>
      {result.paymentId ? <p className="break-words text-small">Payment ID: {result.paymentId}</p> : null}
    </>
  );
};

const BillingSuccess = () => {
  const result = useBillingResult();

  return (
    <div className="flex min-h-screen justify-center bg-background px-5 pb-16 pt-12 text-foreground sm:pt-[12vh]">
      <div className="w-full max-w-[460px]">
        <div className="flex flex-col items-center text-center">
          <BrandMark />
          <p className="mt-5 text-control text-muted-foreground">{EYEBROWS[result.flow] || 'Support received'}</p>
          <h1 className="mt-1 text-heading font-semibold leading-8 tracking-[-0.02em]">{result.headline}</h1>
          <p className="mt-2 text-control text-muted-foreground">{result.detailCopy}</p>
        </div>

        <Card className="mt-8 space-y-1 p-5 text-control text-muted-foreground">
          <p className="text-small">Status</p>
          <Result result={result} />
        </Card>

        <div className="mt-5 grid gap-2.5 sm:grid-cols-2">
          <Button asChild size="lg"><Link to="/billing">Back to billing</Link></Button>
          {result.flow === 'subscription' ? (
            <Button type="button" size="lg" variant="outline" onClick={result.refresh} disabled={!result.isSignedIn || result.refreshing}>
              {result.refreshing ? 'Refreshing...' : (result.isSignedIn ? 'Refresh billing' : 'Sign in to refresh')}
            </Button>
          ) : (
            <Button asChild size="lg" variant="outline"><Link to="/dashboard">Go to dashboard</Link></Button>
          )}
        </div>

        <p className="mt-6 text-center text-small text-muted-foreground">
          Need help with billing? Contact support@airabook.app and include your payment or Stripe session reference.
        </p>
      </div>
    </div>
  );
};

export default BillingSuccess;
