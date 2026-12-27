import { BILLING_PLANS } from '@/lib/billingCatalog';

/** What each plan card says. */
export const PLAN_CARDS = [
  {
    tier: 'free',
    title: 'Free',
    price: '$0',
    subtitle: `${BILLING_PLANS.free.includedCreditsMonthly} starter credits with lightweight workspace limits`,
    features: [
      `${BILLING_PLANS.free.books} books, up to ${BILLING_PLANS.free.pages} total pages`,
      `${BILLING_PLANS.free.storageMb} MB storage cap`,
      'Basic AI help until credits run out',
      'Manual writing and reading always available',
    ],
  },
  {
    tier: 'creator',
    title: 'Creator',
    price: '$7/month',
    subtitle: 'Voice-enabled writing with room for multiple active books',
    features: [
      `${BILLING_PLANS.creator.includedCreditsMonthly.toLocaleString()} monthly credits`,
      `${BILLING_PLANS.creator.books} books, up to ${BILLING_PLANS.creator.pages.toLocaleString()} total pages`,
      `${BILLING_PLANS.creator.storageMb} MB storage cap`,
      'Voice-enabled writing, speech translation, and 625 credit rollover',
    ],
  },
  {
    tier: 'pro',
    title: 'Pro',
    price: '$15/month',
    subtitle: 'For larger libraries and heavier AI-driven production',
    features: [
      `${BILLING_PLANS.pro.includedCreditsMonthly.toLocaleString()} monthly credits`,
      `${BILLING_PLANS.pro.books} books, up to ${BILLING_PLANS.pro.pages.toLocaleString()} total pages`,
      `${Math.floor(BILLING_PLANS.pro.storageMb / 1024)} GB storage cap`,
      'Credits apply to AI, voice, images, and automations',
      '1,750 credit rollover cap',
    ],
  },
  {
    tier: 'premium',
    title: 'Premium',
    price: '$25/month',
    subtitle: 'For media-rich libraries and the highest-volume usage',
    features: [
      `${BILLING_PLANS.premium.includedCreditsMonthly.toLocaleString()} monthly credits`,
      `${BILLING_PLANS.premium.books} books, up to ${BILLING_PLANS.premium.pages.toLocaleString()} total pages`,
      `${Math.floor(BILLING_PLANS.premium.storageMb / 1024)} GB storage cap`,
      'Priority queues and 4,000 credit rollover',
    ],
  },
];
