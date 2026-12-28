import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { doc, getDoc } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { firestore, functions } from '@/lib/firebase';
import { useAuth } from '@/context/AuthContext';
import { getBillingPlanLabel, getCreditBalance, hasVoiceAssistantAccess, normalizePlanState } from '@/lib/billing';

const formatAmount = (amountCents = 0, currency = 'usd') => {
  const formatter = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: currency.toUpperCase(),
    minimumFractionDigits: 2,
  });
  return formatter.format((amountCents || 0) / 100);
};

/** What the page after a payment says, from its address, the payment record and the account's billing. */
const useBillingResult = () => {
  const [searchParams] = useSearchParams();
  const { user, billing } = useAuth();
  const [payment, setPayment] = useState(null);
  const [status, setStatus] = useState('loading');
  const [refreshing, setRefreshing] = useState(false);

  const flow = searchParams.get('flow') || 'support';
  const paymentId = searchParams.get('paymentId');
  const stripeSessionId = searchParams.get('session_id');
  const planState = normalizePlanState(billing);
  const hasVoiceAccess = hasVoiceAssistantAccess(billing);
  const creditBalance = getCreditBalance(billing);

  useEffect(() => {
    let active = true;

    const run = async () => {
      if (flow !== 'support' && flow !== 'credit_pack') {
        setStatus('ready');
        return;
      }

      if (!paymentId) {
        setStatus('missing');
        return;
      }

      try {
        const snapshot = await getDoc(doc(firestore, 'payments', paymentId));
        if (!active) return;
        if (snapshot.exists()) {
          setPayment(snapshot.data());
          setStatus('ready');
          return;
        }
        setStatus('pending');
      } catch (error) {
        console.error('Unable to load support payment', error);
        setStatus('error');
      }
    };

    run();
    return () => {
      active = false;
    };
  }, [flow, paymentId]);

  useEffect(() => {
    if (!user || flow !== 'subscription') {
      return;
    }
    if (hasVoiceAccess || planState === 'past_due' || planState === 'unpaid') {
      return;
    }

    let cancelled = false;
    const refreshBilling = async () => {
      try {
        const callable = httpsCallable(functions, 'refreshBillingState');
        await callable();
        if (!cancelled) {
          setStatus('ready');
        }
      } catch (error) {
        if (!cancelled) {
          console.warn('Initial billing refresh did not complete:', error);
        }
      }
    };
    refreshBilling();
    return () => {
      cancelled = true;
    };
  }, [flow, hasVoiceAccess, planState, user]);

  const handleRefreshBilling = async () => {
    setRefreshing(true);
    try {
      const callable = httpsCallable(functions, 'refreshBillingState');
      await callable();
      setStatus('ready');
    } catch (error) {
      console.error('Unable to refresh billing', error);
      setStatus('error');
    } finally {
      setRefreshing(false);
    }
  };

  const headline = useMemo(() => {
    if (flow === 'subscription') {
      if (hasVoiceAccess) {
        return 'Subscription is active';
      }
      if (planState === 'past_due' || planState === 'unpaid') {
        return 'Subscription needs attention';
      }
      return 'Finishing your subscription';
    }
    if (flow === 'credit_pack') {
      return 'Credit pack successful';
    }
    if (status === 'ready' && payment?.status === 'completed') {
      return 'Support payment successful';
    }
    return 'Thanks for supporting Airabook';
  }, [flow, hasVoiceAccess, payment?.status, planState, status]);

  const detailCopy = useMemo(() => {
    if (flow === 'subscription') {
      if (!user) {
        return 'Sign in again if needed so we can finish syncing your billing state.';
      }
      if (hasVoiceAccess) {
        return `Your ${getBillingPlanLabel(billing)} plan is active with ${creditBalance.toLocaleString()} credits available.`;
      }
      if (planState === 'past_due' || planState === 'unpaid') {
        return 'Stripe reported a billing issue. Update payment details from billing to restore Pro access.';
      }
      return 'Stripe checkout completed. We are confirming your subscription and you can refresh billing if it takes longer than expected.';
    }

    if (flow === 'credit_pack') {
      return `Your credit pack checkout finished. Current balance: ${creditBalance.toLocaleString()} credits.`;
    }

    if (status === 'ready' && payment?.status === 'completed') {
      return `Your one-time support payment of ${formatAmount(payment.amount, payment.currency)} was successful.`;
    }
    if (status === 'pending') {
      return 'We are still confirming your support payment with Stripe.';
    }
    if (status === 'error') {
      return 'We could not confirm the payment yet. You can return to billing and try again.';
    }
    return 'We are confirming things with Stripe. This usually takes a few seconds.';
  }, [billing, creditBalance, flow, hasVoiceAccess, payment, planState, status, user]);

  return {
    flow, paymentId, stripeSessionId, headline, detailCopy, creditBalance, planState,
    planLabel: getBillingPlanLabel(billing),
    amount: payment ? formatAmount(payment.amount, payment.currency) : '--',
    paymentState: payment?.status ? payment.status : status === 'pending' ? 'processing' : 'waiting',
    isSignedIn: Boolean(user), refreshing, refresh: handleRefreshBilling,
  };
};

export default useBillingResult;
