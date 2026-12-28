import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { defaultSpendingLimit, formatCredits, quoteLine } from '@/lib/movies';

/** The price of everything that has not run yet, and the button that spends it. */
export default function MovieQuoteCard({ movie, balance, editable, disabled, approving, onApprove }) {
  const { quote } = movie;
  const [limit, setLimit] = useState(() => defaultSpendingLimit(movie));
  const lowest = (movie.creditsUsed || 0) + quote.credits;
  const short = balance < quote.credits;

  return (
    <section aria-labelledby="movie-quote-title" data-testid="movie-quote"
      className="rounded-card border border-border bg-card p-4">
      <h2 id="movie-quote-title" className="text-section text-foreground">Price</h2>
      <dl className="mt-3 space-y-2 text-control">
        {quote.breakdown.map((line) => (
          <div key={line.step} className="flex justify-between gap-4 text-muted-foreground">
            <dt>{quoteLine(line)}</dt>
            <dd>{formatCredits(line.credits)}</dd>
          </div>
        ))}
        <div className="flex justify-between gap-4 border-t border-border pt-2 font-semibold text-foreground">
          <dt>Total</dt>
          <dd data-testid="movie-quote-total">{formatCredits(quote.credits)} credits</dd>
        </div>
      </dl>
      <p className="mt-3 text-small text-muted-foreground">
        Animated clips are priced by render time, so each can differ a little. You are never charged above your limit.
      </p>
      {editable && (
        <>
          <label className="mt-3 flex items-center justify-between gap-3 text-control text-muted-foreground">
            Spending limit for this video
            <Input type="number" min={lowest} step="1" value={limit} disabled={disabled} className="w-28"
              onChange={(event) => setLimit(Math.floor(Number(event.target.value) || 0))} data-testid="movie-quote-limit" />
          </label>
          {limit < lowest && (
            <p role="alert" className="mt-2 text-small text-destructive [.theme-matrix_&]:!text-red-300">The limit must be at least {formatCredits(lowest)} credits.</p>
          )}
          {short && (
            <p role="alert" data-testid="movie-quote-short"
              className="mt-3 rounded-control border border-destructive/30 bg-destructive/10 px-3 py-2 text-control text-destructive [.theme-matrix_&]:!text-red-300">
              You need {formatCredits(quote.credits)} credits and have {formatCredits(balance)}.{' '}
              <Link to="/billing" className="font-semibold underline">Buy credits</Link> or remove a clip to lower the price.
            </p>
          )}
          <Button variant="appPrimary" className="mt-4 w-full" disabled={disabled || short || limit < lowest}
            onClick={() => onApprove(limit)} data-testid="movie-approve">
            {approving && <Loader2 aria-hidden="true" className="mr-2 h-4 w-4 animate-spin" />}
            Approve and make clips
          </Button>
          <p className="mt-2 text-small text-muted-foreground">Nothing paid runs until you approve.</p>
        </>
      )}
    </section>
  );
}
