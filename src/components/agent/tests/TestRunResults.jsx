import { AlertTriangle, CheckCircle2, ChevronDown, FileText, Loader2, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { NativeSelect } from '@/components/ui/native-select';
import { SkeletonLines } from '@/components/ui/skeleton';
import { isActiveRun } from '@/hooks/useWebsiteAgentTests';
import { formatRunTime, runOutcome } from './testDisplay';

const VERDICTS = {
  PASS: { label: 'Passed', icon: CheckCircle2, className: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' },
  FAIL: { label: 'Failed', icon: XCircle, className: 'bg-destructive/10 text-destructive' },
  ERROR: { label: 'Error', icon: AlertTriangle, className: 'bg-amber-500/10 text-amber-700 dark:text-amber-300' },
};
const NOT_SCORED = { label: 'Not scored', icon: AlertTriangle, className: 'bg-muted text-muted-foreground' };

function Verdict({ value }) {
  const verdict = VERDICTS[value] || NOT_SCORED;
  const Icon = verdict.icon;
  return <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${verdict.className}`}><Icon aria-hidden="true" className="h-3.5 w-3.5" />{verdict.label}</span>;
}

function Detail({ title, children }) {
  return <div><dt className="text-xs font-medium text-muted-foreground">{title}</dt><dd className="mt-1 whitespace-pre-wrap break-words text-sm">{children}</dd></div>;
}

function Result({ result }) {
  return (
    <li data-testid="test-result" className="rounded-xl border border-border">
      <details className="group" open={result.verdict === 'FAIL'}>
        <summary className="flex cursor-pointer list-none items-start gap-3 rounded-xl p-3 hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
          <Verdict value={result.verdict} />
          <span className="min-w-0 flex-1"><span className="block break-words text-sm font-medium">{result.question}</span>{result.reason && <span className="mt-1 block break-words text-xs text-muted-foreground">{result.reason}</span>}</span>
          <ChevronDown aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
        </summary>
        <dl className="space-y-3 border-t border-border p-3">
          <Detail title="You expected">{result.expectedBehavior === 'NO_ANSWER' ? 'The chatbot says it can’t answer.' : result.expectedAnswer}</Detail>
          <Detail title="The chatbot said">{result.actualAnswer || 'No reply.'}</Detail>
          {result.sources?.length > 0 && <Detail title="Sources">{result.sources.map((source) => (
            <span key={source.label} className="flex items-start gap-1.5"><FileText aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />{source.label}</span>
          ))}</Detail>}
        </dl>
      </details>
    </li>
  );
}

function Count({ label, value, className = '' }) {
  return <div className="rounded-xl border border-border px-3 py-2"><dt className="text-xs text-muted-foreground">{label}</dt><dd className={`mt-0.5 text-lg font-semibold ${className}`}>{value}</dd></div>;
}

export default function TestRunResults({ runs, runQuery, selectedRunId, onSelectRun }) {
  const run = runQuery.data;
  if (!selectedRunId) {
    return <p className="rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">No results yet. Add your questions, then select Run tests.</p>;
  }
  return (
    <div className="space-y-4">
      {runs.length > 1 && <div className="space-y-1.5">
        <label htmlFor="agent-test-run" className="text-xs font-medium text-muted-foreground">Test run</label>
        <NativeSelect id="agent-test-run" data-testid="test-run-select" value={selectedRunId} onChange={(event) => onSelectRun(event.target.value)}>
          {runs.map((item) => <option key={item.id} value={item.id}>{formatRunTime(item.createdAt)} · {runOutcome(item)}</option>)}
        </NativeSelect>
      </div>}

      {!run && runQuery.isError && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/30 p-3 text-sm text-destructive">
        Couldn’t load this test run.<Button type="button" variant="outline" size="sm" onClick={() => void runQuery.refetch()}>Retry</Button>
      </div>}
      {!run && !runQuery.isError && <SkeletonLines label="Loading results…" className="rounded-xl border border-border p-3" />}

      {run && <>
        {isActiveRun(run) ? <div data-testid="test-run-progress" className="rounded-xl border border-border p-3">
          <p className="flex items-center gap-2 text-sm font-medium"><Loader2 aria-hidden="true" className="h-4 w-4 animate-spin text-app-iris" />{run.status === 'QUEUED' ? 'Waiting to start…' : `Asked ${run.completed} of ${run.total} questions`}</p>
          <div role="progressbar" aria-label="Test progress" aria-valuemin={0} aria-valuemax={run.total} aria-valuenow={run.completed} className="mt-3 h-2 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-app-iris transition-all" style={{ width: `${(run.completed / run.total) * 100}%` }} />
          </div>
          <p className="mt-2 text-xs text-muted-foreground">You can leave this page. The test keeps running.</p>
        </div> : <dl data-testid="test-run-summary" className="grid grid-cols-3 gap-2">
          <Count label="Passed" value={run.passed} className="text-emerald-700 dark:text-emerald-300" />
          <Count label="Failed" value={run.failed} className={run.failed ? 'text-destructive' : ''} />
          <Count label="Errors" value={run.errors} className={run.errors ? 'text-amber-700 dark:text-amber-300' : ''} />
        </dl>}
        {run.status === 'FAILED' && <p role="alert" className="flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
          <AlertTriangle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />This test stopped after {run.completed} of {run.total} questions. Run it again to check them all.
        </p>}
        <p className="text-xs text-muted-foreground">{formatRunTime(run.createdAt)} · {run.approvedSourceCount} approved {run.approvedSourceCount === 1 ? 'file' : 'files'} · {run.model}</p>
        {run.results.length > 0 && <ol className="space-y-2">{run.results.map((result) => <Result key={result.id} result={result} />)}</ol>}
      </>}
    </div>
  );
}
