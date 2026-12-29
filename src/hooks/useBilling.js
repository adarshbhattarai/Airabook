import { useMemo, useState } from 'react';
import { httpsCallable } from 'firebase/functions';
import { functions } from '@/lib/firebase';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/components/ui/use-toast';
import {
  getCreditBalance,
  getBillingPlanLabel,
  getIncludedCreditsMonthly,
  hasSpeechTranslationAccess,
  hasVoiceAssistantAccess,
  isBillingRecoverable,
  isCanceledButStillActive,
  isCreditDepleted,
  isProTier,
  normalizePlanState,
  normalizePlanTier,
} from '@/lib/billing';

const formatDate = (value) => {
  if (!value) return '';
  const date = value?.toDate ? value.toDate() : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
};

/** The account's plan and credits, and the calls that open checkout or the billing portal. */
const useBilling = () => {
  const { billing } = useAuth();
  const { toast } = useToast();

  const [loadingAction, setLoadingAction] = useState('');

  const planState = normalizePlanState(billing);
  const isProSubscriber = isProTier(billing);
  const hasVoiceAccess = hasVoiceAssistantAccess(billing);
  const hasTranslationAccess = hasSpeechTranslationAccess(billing);
  const planLabel = getBillingPlanLabel(billing);
  const creditBalance = getCreditBalance(billing);
  const includedCreditsMonthly = getIncludedCreditsMonthly(billing);
  const renewsOn = formatDate(billing?.currentPeriodEnd);
  const showRefresh = isBillingRecoverable(billing) || (!billing?.planTier || planState === 'inactive');

  const statusCopy = useMemo(() => {
    if (isCanceledButStillActive(billing) && renewsOn) {
      return `Your Pro access stays active until ${renewsOn}.`;
    }
    if (planState === 'past_due' || planState === 'unpaid') {
      return 'Your subscription needs attention before Pro features can continue.';
    }
    if (planState === 'incomplete' || planState === 'inactive') {
      return 'We are still confirming your billing details.';
    }
    if (isProSubscriber && renewsOn) {
      return `Your plan renews on ${renewsOn}.`;
    }
    return 'Upgrade for more monthly credits, voice-enabled writing, storage, and AI-triggered workflows.';
  }, [isProSubscriber, planState, renewsOn]);

  const startSubscriptionCheckout = async (tier) => {
    setLoadingAction(`subscription:${tier}`);
    try {
      const callable = httpsCallable(functions, 'createSubscriptionCheckoutSession');
      const response = await callable({
        tier,
        successUrl: `${window.location.origin}/billing/success`,
        cancelUrl: `${window.location.origin}/billing`,
      });

      if (!response?.data?.checkoutUrl) {
        throw new Error('Stripe subscription checkout URL was not returned.');
      }
      window.location.href = response.data.checkoutUrl;
    } catch (error) {
      toast({
        title: 'Unable to start subscription checkout',
        description: error?.message || 'Please try again.',
        variant: 'destructive',
      });
      setLoadingAction('');
    }
  };

  const startCreditPackCheckout = async (packId) => {
    setLoadingAction(`pack:${packId}`);
    try {
      const callable = httpsCallable(functions, 'createCreditPackCheckoutSession');
      const response = await callable({
        packId,
        successUrl: `${window.location.origin}/billing/success`,
        cancelUrl: `${window.location.origin}/billing`,
      });

      if (!response?.data?.checkoutUrl) {
        throw new Error('Stripe credit pack checkout URL was not returned.');
      }
      window.location.href = response.data.checkoutUrl;
    } catch (error) {
      toast({
        title: 'Unable to start credit pack checkout',
        description: error?.message || 'Please try again.',
        variant: 'destructive',
      });
      setLoadingAction('');
    }
  };

  const openBillingPortal = async () => {
    setLoadingAction('portal');
    try {
      const callable = httpsCallable(functions, 'createBillingPortalSession');
      const response = await callable({
        returnUrl: `${window.location.origin}/billing`,
      });

      if (!response?.data?.url) {
        throw new Error('Stripe billing portal URL was not returned.');
      }
      window.location.href = response.data.url;
    } catch (error) {
      toast({
        title: 'Unable to open billing portal',
        description: error?.message || 'Please try again.',
        variant: 'destructive',
      });
      setLoadingAction('');
    }
  };

  const refreshBilling = async () => {
    setLoadingAction('refresh');
    try {
      const callable = httpsCallable(functions, 'refreshBillingState');
      await callable();
      toast({
        title: 'Billing refreshed',
        description: 'Your latest Stripe billing state has been synced.',
      });
    } catch (error) {
      toast({
        title: 'Unable to refresh billing',
        description: error?.message || 'Please try again.',
        variant: 'destructive',
      });
    } finally {
      setLoadingAction('');
    }
  };

  return {
    planTier: normalizePlanTier(billing?.planTier), planLabel, statusCopy, creditBalance, includedCreditsMonthly,
    isDepleted: isCreditDepleted(billing), hasVoiceAccess, hasTranslationAccess, showRefresh,
    renewsOn: isProSubscriber ? renewsOn : '',
    canManagePlan: planState !== 'inactive' && hasVoiceAccess,
    loadingAction, startSubscriptionCheckout, startCreditPackCheckout, openBillingPortal, refreshBilling,
  };
};

export default useBilling;
