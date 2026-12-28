import React from 'react';
import { Check, Loader2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';

export const Spinner = () => <Loader2 aria-hidden="true" className="mr-2 h-4 w-4 animate-spin" />;

/** One plan. `main` gives it the page's single filled button. */
const PlanCard = ({ plan, current, main, canManage, loadingAction, onChoose, onManage, onStartFree }) => {
  const choosing = `subscription:${plan.tier}`;
  return (
    // An outline, because the dark and matrix card styles set their own border.
    <Card as="article" className={cn('flex flex-col p-5', current && 'outline outline-1 -outline-offset-1 outline-primary')}>
      <div className="flex min-h-[24px] items-center justify-between gap-2">
        <h3 className="text-body font-semibold text-foreground">{plan.title}</h3>
        {current && <Badge>Current plan</Badge>}
      </div>
      <p className="mt-2 text-title text-foreground">{plan.price}</p>
      <p className="mt-1 text-small text-muted-foreground">{plan.subtitle}</p>
      <ul className="mb-6 mt-5 space-y-2.5">
        {plan.features.map((feature) => (
          <li key={feature} className="flex gap-2 text-control text-foreground">
            <Check aria-hidden="true" className="mt-[3px] h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            <span>{feature}</span>
          </li>
        ))}
      </ul>
      <div className="mt-auto space-y-2">
        {plan.tier === 'free' ? (
          <Button type="button" variant="outline" className="w-full" onClick={onStartFree}>Start free</Button>
        ) : (
          <Button type="button" variant={main ? 'default' : 'outline'} className="w-full"
            onClick={() => onChoose(plan.tier)} disabled={loadingAction !== '' && loadingAction !== choosing}>
            {loadingAction === choosing && <Spinner />}
            Choose {plan.title}
          </Button>
        )}
        {canManage && plan.tier !== 'free' && (
          <Button type="button" variant="ghost" className="w-full text-muted-foreground" onClick={onManage} disabled={loadingAction !== '' && loadingAction !== 'portal'}>
            {loadingAction === 'portal' && <Spinner />}
            Manage
          </Button>
        )}
      </div>
    </Card>
  );
};

export default PlanCard;
