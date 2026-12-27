import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, RefreshCw, X } from 'lucide-react';
import PageTitle, { PageContent } from '@/components/app/PageTitle';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { NativeSelect } from '@/components/ui/native-select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, listCellClass, listHeadClass } from '@/components/ui/table';
import DailyCostChart from '@/components/admin/DailyCostChart';
import { getUsageReport } from '@/services/adminUsageService';
import { featureName, formatBytes, formatCount, formatDay, formatUsd, lastDays } from '@/lib/usageReport';

const RANGES = [7, 30, 90, 365];

const Stat = ({ label, value, note }) => (
  <Card className="px-4 py-3.5">
    <p className="text-small text-muted-foreground">{label}</p>
    <p className="mt-0.5 text-title text-foreground">{value}</p>
    <p className="mt-0.5 text-small text-muted-foreground">{note}</p>
  </Card>
);

/** Rows with a bar for their share of the largest one. */
const CostList = ({ title, rows, name, testId }) => {
  const max = Math.max(0, ...rows.map((row) => Number(row.costUsd)));
  return (
    <Card as="section" className="p-5" data-testid={testId}>
      <h2 className="mb-4 text-section text-foreground">{title}</h2>
      {rows.length === 0 && <p className="text-control text-muted-foreground">No AI use in this period.</p>}
      <ul className="space-y-4">
        {rows.map((row) => (
          <li key={row.name}>
            <div className="flex items-baseline justify-between gap-4 text-control">
              <span className="min-w-0 [overflow-wrap:anywhere]">{name(row.name)}</span>
              <span className="shrink-0 font-medium tabular-nums">
                {row.unpricedActions === row.actions ? 'No price' : formatUsd(row.costUsd)}
              </span>
            </div>
            <div className="mt-1.5 h-2">
              <div className="h-full rounded-r bg-[var(--usage-ai)]" style={{ width: max ? `${(row.costUsd / max) * 100}%` : 0 }} />
            </div>
            <p className="mt-1 text-small text-muted-foreground">
              {formatCount(row.actions)} {row.actions === 1 ? 'action' : 'actions'}
              {row.inputTokens + row.outputTokens > 0
                && ` · ${formatCount(row.inputTokens)} tokens in, ${formatCount(row.outputTokens)} out`}
            </p>
          </li>
        ))}
      </ul>
    </Card>
  );
};

const accountLabel = (account) => account.name || account.ownerEmail
  || (account.accountId ? 'Deleted account' : 'No account');

const UsageCosts = () => {
  const [days, setDays] = useState(30);
  const [account, setAccount] = useState(null);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const latest = useRef(0);

  const load = useCallback(async () => {
    const request = ++latest.current;
    setLoading(true);
    setError('');
    try {
      const next = await getUsageReport({ ...lastDays(days), accountId: account?.accountId });
      if (request === latest.current) setReport(next);
    } catch (failure) {
      if (request !== latest.current) return;
      setReport(null);
      setError(failure.status === 403
        ? 'Your account does not have permission to view usage.'
        : 'Unable to load usage. Please try again.');
    } finally {
      if (request === latest.current) setLoading(false);
    }
  }, [days, account]);

  useEffect(() => {
    load();
  }, [load]);

  const totals = report?.totals;
  return (
    <PageContent className="usage-costs" data-testid="usage-costs">
      <PageTitle
        title="Usage and cost"
        description={`What AI and storage cost Airabook, by account. This is not what users pay in credits.${report ? `\n${formatDay(report.from)} to ${formatDay(report.to)}, UTC days` : ''}`}
        actions={(
          <>
            <NativeSelect aria-label="Period" data-testid="usage-period" className="w-auto" value={days} onChange={(event) => setDays(Number(event.target.value))}>
              {RANGES.map((range) => <option key={range} value={range}>Last {range} days</option>)}
            </NativeSelect>
            <Button variant="outline" onClick={load} disabled={loading} data-testid="usage-refresh">
              {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
              Refresh
            </Button>
          </>
        )}
      />

      {account && (
        <div className="mb-6 flex flex-wrap items-center gap-3 text-control" data-testid="usage-account-filter">
          <span>Showing only <strong>{accountLabel(account)}</strong></span>
          <Button variant="outline" size="sm" onClick={() => setAccount(null)}><X className="mr-1 h-4 w-4" />Show all accounts</Button>
        </div>
      )}

      {error && (
        <Card className="px-5 py-10 text-center text-control">
          <p role="alert" className="mb-4 text-destructive">{error}</p>
          <Button variant="outline" onClick={load}>Retry</Button>
        </Card>
      )}
      {loading && !report && !error && <p role="status" className="text-control text-muted-foreground">Loading usage…</p>}

      {report && (
        <div className={`space-y-6 transition-opacity ${loading ? 'opacity-60' : ''}`} aria-busy={loading}>
          {report.pricesMissing.length > 0 && (
            <p role="alert" className="rounded-card border border-border bg-muted px-4 py-3 text-control">
              Some cost is missing: there is no price for {report.pricesMissing.join(', ')}. Add it to the model_price table.
            </p>
          )}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat label="Total cost" value={formatUsd(totals.costUsd)} note={`${formatCount(totals.creditsCharged)} credits charged to users`} />
            <Stat label="AI cost" value={formatUsd(totals.aiCostUsd)} note={`${formatCount(totals.actions)} actions`} />
            <Stat label="Storage cost" value={formatUsd(totals.storageCostUsd)} note={`${formatBytes(totals.storedBytes)} stored`} />
            <Stat
              label="Tokens"
              value={formatCount(totals.inputTokens + totals.outputTokens)}
              note={`${formatCount(totals.inputTokens)} in, ${formatCount(totals.outputTokens)} out`}
            />
          </div>
          {totals.estimatedActions > 0 && (
            <p className="text-control text-muted-foreground">
              Token counts of {formatCount(totals.estimatedActions)} of {formatCount(totals.actions)} actions are estimated from text length.
            </p>
          )}

          <Card as="section" className="p-5">
            <h2 className="mb-4 text-section text-foreground">Cost per day</h2>
            <DailyCostChart days={report.days} />
          </Card>

          <Card as="section" className="p-5" data-testid="usage-accounts">
            <h2 className="mb-4 text-section text-foreground">Accounts</h2>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className={`${listHeadClass} pl-0`}>Account</TableHead>
                    <TableHead className={`${listHeadClass} text-right`}>Total</TableHead>
                    <TableHead className={`${listHeadClass} text-right`}>AI</TableHead>
                    <TableHead className={`${listHeadClass} text-right`}>Storage</TableHead>
                    <TableHead className={`${listHeadClass} text-right`}>Stored</TableHead>
                    <TableHead className={`${listHeadClass} text-right`}>Tokens</TableHead>
                    <TableHead className={`${listHeadClass} text-right`}>Credits</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {report.accounts.length === 0 && (
                    <TableRow><TableCell colSpan={7} className="py-10 text-center text-muted-foreground">No usage in this period.</TableCell></TableRow>
                  )}
                  {report.accounts.map((row) => (
                    <TableRow key={row.accountId || 'none'}>
                      <TableCell className={`${listCellClass} min-w-[180px] pl-0`}>
                        {row.accountId && !account
                          ? <Button variant="link" className="h-auto p-0 text-left" onClick={() => setAccount(row)}>{accountLabel(row)}</Button>
                          : <span className="font-medium">{accountLabel(row)}</span>}
                        <p className="text-small text-muted-foreground">
                          {row.type === 'ENTERPRISE' ? 'Workspace' : row.type === 'PERSONAL' ? row.ownerEmail || 'Personal' : 'Not linked to an account'}
                        </p>
                      </TableCell>
                      <TableCell className={`${listCellClass} text-right font-medium tabular-nums`}>{formatUsd(Number(row.aiCostUsd) + Number(row.storageCostUsd))}</TableCell>
                      <TableCell className={`${listCellClass} text-right tabular-nums`}>{formatUsd(row.aiCostUsd)}</TableCell>
                      <TableCell className={`${listCellClass} text-right tabular-nums`}>{formatUsd(row.storageCostUsd)}</TableCell>
                      <TableCell className={`${listCellClass} text-right tabular-nums`}>{formatBytes(row.storedBytes)}</TableCell>
                      <TableCell className={`${listCellClass} text-right tabular-nums`}>{formatCount(row.inputTokens + row.outputTokens)}</TableCell>
                      <TableCell className={`${listCellClass} text-right tabular-nums`}>{formatCount(row.creditsCharged)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </Card>

          <div className="grid gap-6 lg:grid-cols-2">
            <CostList title="By feature" rows={report.features} name={featureName} testId="usage-features" />
            <CostList title="By model" rows={report.models} name={(model) => (model === 'unknown' ? 'Model not recorded' : model)} testId="usage-models" />
          </div>
        </div>
      )}
    </PageContent>
  );
};

export default UsageCosts;
