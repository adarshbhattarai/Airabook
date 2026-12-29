import React from 'react';
import { Link } from 'react-router-dom';
import { Check, ChevronDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PLANS } from './homeContent';
import { Container, SectionTitle } from './homeParts';

const Plan = ({ plan, startPath }) => (
  <div className="flex flex-col bg-card p-6">
    <h3 className="text-section">{plan.name}</h3>
    <p className="mt-3.5"><span className="text-[34px] font-semibold leading-normal tracking-[-0.03em]">{plan.price}</span>{plan.isMonthly && <span className="text-muted-foreground">/month</span>}</p>
    <p className="mb-5 mt-1.5 text-body text-muted-foreground min-[1101px]:min-h-12">{plan.text}</p>
    <Button asChild variant={plan.to ? 'outline' : 'default'} className="w-full max-md:h-10"><Link to={plan.to || startPath}>{plan.action}</Link></Button>
    <ul className="mt-5 grid gap-[9px] text-[13.5px] leading-5">
      {plan.features.map((feature) => <li key={feature} className="flex gap-[9px]"><Check aria-hidden="true" className="mt-[3px] h-3.5 w-3.5 shrink-0 text-muted-foreground" />{feature}</li>)}
    </ul>
  </div>
);

const PlanLimits = () => (
  <details className="group mt-4 text-control">
    <summary className="inline-flex min-h-10 cursor-pointer list-none items-center gap-1.5 rounded-control font-medium text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
      Storage and credit rollover<ChevronDown aria-hidden="true" className="h-4 w-4 transition-transform group-open:rotate-180" />
    </summary>
    <table className="mt-2 w-full max-w-[560px] text-left">
      <thead className="text-muted-foreground"><tr>{['Plan', 'Storage', 'Credits kept for next month'].map((heading) => <th key={heading} scope="col" className="py-2 pr-4 font-medium">{heading}</th>)}</tr></thead>
      <tbody>
        {PLANS.map((plan) => (
          <tr key={plan.name} className="border-t border-border"><th scope="row" className="py-2 pr-4 font-medium">{plan.name}</th><td className="py-2 pr-4">{plan.storage}</td><td className="py-2">{plan.rollover}</td></tr>
        ))}
      </tbody>
    </table>
  </details>
);

const HomePricing = ({ startPath }) => (
  <section id="pricing" className="scroll-mt-14 py-[72px] md:py-28">
    <Container>
      <SectionTitle>Start free. Upgrade when your shelf fills up.</SectionTitle>
      <div className="mt-11 grid gap-px overflow-hidden rounded-[14px] border border-border bg-border md:grid-cols-2 min-[1101px]:grid-cols-4">
        {PLANS.map((plan) => <Plan key={plan.name} plan={plan} startPath={startPath} />)}
      </div>
      <PlanLimits />
    </Container>
  </section>
);

export default HomePricing;
