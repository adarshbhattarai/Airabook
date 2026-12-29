import React from 'react';
import { Spinner } from '@/components/billing/PlanCard';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { CREDIT_PACKS } from '@/lib/billingCatalog';

const CreditPacks = ({ loadingAction, onBuy }) => (
  <div className="grid gap-4 sm:grid-cols-3">
    {CREDIT_PACKS.map((pack) => (
      <Card key={pack.id} className="flex items-center justify-between gap-3 p-4 sm:flex-col sm:items-stretch lg:flex-row lg:items-center">
        <div>
          <p className="text-control font-semibold text-foreground">{pack.label}</p>
          <p className="mt-0.5 text-control text-muted-foreground">{pack.priceLabel}</p>
        </div>
        <Button type="button" variant="outline" onClick={() => onBuy(pack.id)} disabled={loadingAction !== '' && loadingAction !== `pack:${pack.id}`}>
          {loadingAction === `pack:${pack.id}` && <Spinner />}
          Buy pack
        </Button>
      </Card>
    ))}
  </div>
);

export default CreditPacks;
