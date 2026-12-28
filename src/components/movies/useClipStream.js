import { useCallback, useEffect, useRef } from 'react';
import { useToast } from '@/components/ui/use-toast';
import { activeClipStatus, normalizeVideoErrorMessage } from '@/lib/movieClips';
import { getPageClip, streamPageClip } from '@/services/videoJobsService';

/** Follows the clip being made: its live stream first, then a check every five seconds until it is done. */
export function useClipStream({ bookId: selectedBookId, jobs, selectedJobId, onJob: handleJobUpdate }) {
  const { toast } = useToast();
  const streamAbortRef = useRef(null);

  useEffect(() => () => {
    streamAbortRef.current?.abort();
  }, []);

  const startStream = useCallback(async (bookId, jobId) => {
    if (!bookId || !jobId) return;
    streamAbortRef.current?.abort();
    const controller = new AbortController();
    streamAbortRef.current = controller;

    try {
      const onEvent = (_type, payload) => {
        if (!controller.signal.aborted && payload?.job) handleJobUpdate(payload.job);
      };
      let job;
      try {
        job = await streamPageClip({ bookId, jobId, signal: controller.signal, onEvent });
      } catch (error) {
        if (controller.signal.aborted) throw error;
      }
      while (!controller.signal.aborted && (!job || activeClipStatus(job.status))) {
        await new Promise((resolve) => setTimeout(resolve, 5000));
        if (controller.signal.aborted) break;
        job = await getPageClip({ bookId, jobId, signal: controller.signal });
        if (!controller.signal.aborted) handleJobUpdate(job);
      }
    } catch (streamError) {
      if (streamError?.name !== 'AbortError') {
        toast({
          title: 'Video updates paused',
          description: normalizeVideoErrorMessage(streamError.message, 'Could not keep the page clip stream open.'),
          variant: 'destructive',
        });
      }
    } finally {
      if (streamAbortRef.current === controller) {
        streamAbortRef.current = null;
      }
    }
  }, [handleJobUpdate, toast]);

  const activeJobId = jobs.find(job => activeClipStatus(job.status) && job.jobId === selectedJobId)?.jobId
    || jobs.find(job => activeClipStatus(job.status))?.jobId;

  useEffect(() => {
    if (activeJobId && selectedBookId) {
      startStream(selectedBookId, activeJobId);
      return;
    }
    streamAbortRef.current?.abort();
  }, [selectedBookId, activeJobId, startStream]);
}
