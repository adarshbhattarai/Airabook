import { AlertTriangle, RefreshCw } from 'lucide-react';
import { describeLoadError } from '@/components/chatbots/chatbotConfiguration';
import { Button } from '@/components/ui/button';

/** Shown when the saved settings could not be read. Nothing can be published from here. */
export default function ChatbotLoadError({ query: agentQuery }) {
  const problem = describeLoadError(agentQuery.error);
  return (
    <div className="flex min-h-[28rem] items-center justify-center p-6">
      <div role="alert" data-testid="website-agent-load-error" className="w-full max-w-lg rounded-card border border-border bg-card p-6 shadow-appSoft">
        <div className="flex items-start gap-3">
          <AlertTriangle aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
          <div className="min-w-0">
            <h2 className="text-section text-foreground">{problem.title}</h2>
            <p className="mt-1 text-small text-muted-foreground">{problem.detail}</p>
            {(agentQuery.error?.status || problem.requestId) && <p className="mt-3 font-mono text-tiny text-muted-foreground">
              {agentQuery.error?.status ? `HTTP ${agentQuery.error.status}` : ''}{problem.requestId ? ` · request ${problem.requestId}` : ''}
            </p>}
          </div>
        </div>
        {problem.retry && <Button variant="outline" className="mt-5 gap-1.5" disabled={agentQuery.isFetching} onClick={() => void agentQuery.refetch()}>
          <RefreshCw aria-hidden="true" className={`h-4 w-4 ${agentQuery.isFetching ? 'animate-spin' : ''}`} />Retry
        </Button>}
      </div>
    </div>
  );
}
