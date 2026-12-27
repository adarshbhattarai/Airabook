import React from 'react';
import { useNavigate } from 'react-router-dom';
import PageTitle, { PageContent } from '@/components/app/PageTitle';
import CreditPacks from '@/components/billing/CreditPacks';
import CurrentPlan from '@/components/billing/CurrentPlan';
import PlanCard from '@/components/billing/PlanCard';
import useBilling from '@/hooks/useBilling';
import { COMMON_CREDIT_ESTIMATES, HOW_CREDITS_WORK } from '@/lib/billingCatalog';
import { PLAN_CARDS } from '@/lib/planCards';

const Section = ({ title, description, children }) => (
  <section>
    <h2 className="text-section text-foreground">{title}</h2>
    {description && <p className="mt-0.5 text-control text-muted-foreground">{description}</p>}
    <div className="mt-4">{children}</div>
  </section>
);

const BillingPage = () => {
  const navigate = useNavigate();
  const billing = useBilling();
  const { hasVoiceAccess, hasTranslationAccess, loadingAction } = billing;
  // The page has one filled button: managing a running subscription, or else the first plan above the current one.
  const currentIndex = PLAN_CARDS.findIndex((plan) => plan.tier === billing.planTier);
  const mainTier = hasVoiceAccess ? '' : PLAN_CARDS[currentIndex + 1]?.tier;
  const usageStatus = [
    ['Voice access', hasVoiceAccess ? 'Enabled on your account.' : 'Unlocked on Creator and above when credits are available.'],
    ['Speech translation', hasTranslationAccess ? 'Enabled on your account.' : 'Uses the same credit wallet as voice.'],
    ['Credit state', billing.isDepleted ? 'Credits are exhausted. Buy a pack or wait for the next cycle.' : `${billing.creditBalance.toLocaleString()} credits remaining.`],
  ];

  return (
    <PageContent>
      <PageTitle
        title="Plans & Credits"
        description="Each plan has hard workspace caps for books, pages, and storage, plus a monthly credit pool that meters AI writing, voice usage, storage retention, and automation."
      />
      <div className="space-y-10">
        <CurrentPlan billing={billing} />

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {PLAN_CARDS.map((plan) => (
            <PlanCard
              key={plan.tier}
              plan={plan}
              current={plan.tier === billing.planTier}
              main={plan.tier === mainTier}
              canManage={billing.canManagePlan}
              loadingAction={loadingAction}
              onChoose={billing.startSubscriptionCheckout}
              onManage={billing.openBillingPortal}
              onStartFree={() => navigate('/v2/login')}
            />
          ))}
        </div>

        <Section title="Credit packs" description="Buy extra credits without changing your subscription.">
          <CreditPacks loadingAction={loadingAction} onBuy={billing.startCreditPackCheckout} />
        </Section>

        <div className="grid gap-10 lg:grid-cols-2 lg:gap-16">
          <Section title="Common credit costs">
            <dl className="divide-y divide-border border-y border-border text-control">
              {COMMON_CREDIT_ESTIMATES.map((item) => (
                <div key={item.label} className="flex items-center justify-between gap-4 py-2.5">
                  <dt className="text-foreground">{item.label}</dt>
                  <dd className="shrink-0 font-medium text-foreground">{item.credits}</dd>
                </div>
              ))}
            </dl>
          </Section>
          <Section title="Usage status">
            <dl className="divide-y divide-border border-y border-border text-control">
              {usageStatus.map(([label, value]) => (
                <div key={label} className="py-2.5">
                  <dt className="font-medium text-foreground">{label}</dt>
                  <dd className="mt-0.5 text-muted-foreground">{value}</dd>
                </div>
              ))}
            </dl>
          </Section>
        </div>

        <Section title="How credits work">
          <ul className="list-disc space-y-1.5 pl-4 text-control text-muted-foreground">
            {HOW_CREDITS_WORK.map((item) => <li key={item}>{item}</li>)}
          </ul>
        </Section>
      </div>
    </PageContent>
  );
};

export default BillingPage;
