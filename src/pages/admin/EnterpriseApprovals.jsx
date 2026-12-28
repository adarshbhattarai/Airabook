import React from 'react';
import { Loader2, RefreshCw } from 'lucide-react';
import RequestDialog from '@/components/admin/RequestDialog';
import RequestQueue, { WaitingCounts } from '@/components/admin/RequestQueue';
import PageTitle, { PageContent } from '@/components/app/PageTitle';
import { Button } from '@/components/ui/button';
import useEnterpriseQueue from '@/hooks/useEnterpriseQueue';
import useEnterpriseReview from '@/hooks/useEnterpriseReview';

const EnterpriseApprovals = () => {
  const queue = useEnterpriseQueue();
  const review = useEnterpriseReview(queue.load);

  return (
    <PageContent>
      <PageTitle
        title="Enterprise requests"
        description="Review organization details and decide which Enterprise workspaces can join Airabook."
        actions={(
          <Button onClick={queue.load} variant="outline" disabled={queue.loading}>
            {queue.loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
            Refresh queue
          </Button>
        )}
      />
      <WaitingCounts queue={queue} />
      <RequestQueue queue={queue} onOpen={review.openRequest} />
      <RequestDialog review={review} />
    </PageContent>
  );
};

export default EnterpriseApprovals;
