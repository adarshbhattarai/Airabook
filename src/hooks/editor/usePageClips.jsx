import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { ToastAction } from '@/components/ui/toast';
import { useToast } from '@/components/ui/use-toast';
import { pageTemplates } from '@/constants/pageTemplates';
import { useAuth } from '@/context/AuthContext';
import { clipNotification, pageClipMoviesUrl, settledClipJobs } from '@/lib/pageClipNotifications';
import { createPageClip, listPageClipsForBook } from '@/services/videoJobsService';

export const usePageClips = ({
  bookId,
  book,
  pages,
  pageRefs,
  viewMode,
  selectedChapterId,
  selectedPageId,
  activePageId,
  readOnlyRoute,
  isOwner,
  collaborationPermissions,
}) => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [creatingVideoJob, setCreatingVideoJob] = useState(false);
  const [videoDialogOpen, setVideoDialogOpen] = useState(false);
  const [videoDialogContext, setVideoDialogContext] = useState({ pageId: null, instruction: '' });
  // Clips started from this page that the user hasn't been told about yet, keyed by job id.
  const pendingClipJobsRef = useRef(new Map());
  // Keeps the clip list polling while tracked clips run, even outside the writing-page view.
  const [pendingClipCount, setPendingClipCount] = useState(0);

  const currentVideoPageId = activePageId || selectedPageId || '';
  const canCreateVideo = !readOnlyRoute && !!selectedChapterId && (isOwner || collaborationPermissions.canManageMedia);
  const hasWritingPages = (book?.layoutMode ?? 'standard') === 'standard'
    && pages.some((page) => !page.id.startsWith('temp_') && !pageTemplates[page.type]);
  const pageClipsQuery = useQuery({
    queryKey: ['book-page-clips', user?.uid, bookId],
    queryFn: ({ signal }) => listPageClipsForBook(bookId, { signal }),
    enabled: !!(user?.uid && bookId) && ((viewMode === 'pages' && hasWritingPages) || pendingClipCount > 0),
    staleTime: 0,
    refetchInterval: ({ state }) => state.data?.some((job) =>
      ['QUEUED', 'GENERATING', 'DRAFTING', 'RENDERING'].includes(job.status)) ? 5000 : false,
  });
  const clipsByPage = useMemo(() => {
    const clips = new Map();
    // Spring returns the most recently updated jobs first. A saved preview can
    // still be played while the same job is being revised or rendered again.
    for (const job of pageClipsQuery.data ?? []) {
      if (!job.chapterId || !job.pageId || !job.previewUrl) continue;
      const key = `${job.chapterId}/${job.pageId}`;
      if (!clips.has(key)) clips.set(key, job.previewUrl);
    }
    return clips;
  }, [pageClipsQuery.data]);

  const directClipStatusByPage = useMemo(() => {
    const statuses = new Map();
    for (const job of pageClipsQuery.data ?? []) {
      if (!job.model || job.model === 'manim' || !job.chapterId || !job.pageId) continue;
      const key = `${job.chapterId}/${job.pageId}`;
      if (!statuses.has(key)) statuses.set(key, job.status);
    }
    return statuses;
  }, [pageClipsQuery.data]);

  // Tell the user when a clip they started from this page finishes.
  useEffect(() => {
    const pending = pendingClipJobsRef.current;
    const settled = settledClipJobs(new Set(pending.keys()), pageClipsQuery.data);
    const note = clipNotification(settled);
    if (!note) return;
    const first = pending.get(note.jobId ?? settled[0].jobId);
    for (const { jobId } of settled) pending.delete(jobId);
    setPendingClipCount(pending.size);
    // Several clips finishing at once share one toast, because only one toast shows at a time.
    const moviesUrl = note.jobId
      ? pageClipMoviesUrl({ bookId, chapterId: first.chapterId, pageId: first.pageId, jobId: note.jobId })
      : `/movies?${new URLSearchParams({ bookId }).toString()}`;
    toast({
      title: note.title,
      description: note.description,
      ...(note.failed ? { variant: 'destructive' } : {}),
      ...(note.actionLabel ? {
        action: (
          <ToastAction altText="Open the clip in Movies" onClick={() => navigate(moviesUrl)}>
            {note.actionLabel}
          </ToastAction>
        ),
      } : {}),
    });
  }, [bookId, navigate, pageClipsQuery.data, toast]);

  // Step 1: "Generate Clip" button click → open the prompt dialog
  const handleCreateVideo = useCallback(({ pageId, instruction } = {}) => {
    const targetPageId = pageId || currentVideoPageId || '';
    const targetPage = targetPageId ? pages.find((p) => p.id === targetPageId) || null : null;

    if (!selectedChapterId || !targetPageId || !targetPage) {
      toast({
        title: 'Select a page first',
        description: 'Open the page you want to turn into a clip, then try again.',
        variant: 'destructive',
      });
      return;
    }

    if (targetPageId.startsWith('temp_')) {
      toast({
        title: 'Save this page first',
        description: 'New pages need to be saved once before their video clip can be generated.',
        variant: 'destructive',
      });
      return;
    }

    const defaultInstruction = typeof instruction === 'string' && instruction.trim()
      ? instruction.trim()
      : '';

    setVideoDialogContext({ pageId: targetPageId, instruction: defaultInstruction });
    setVideoDialogOpen(true);
  }, [currentVideoPageId, pages, selectedChapterId, toast]);

  // Step 2: User confirms in dialog → close it, then save the page and start the job in the background.
  // The user stays on the page; a toast says when the clip is ready (see the effect below).
  const handleConfirmVideoDialog = useCallback(async ({
    instruction, quality, model, preset, planningModel, referenceImage,
  }) => {
    const { pageId: targetPageId } = videoDialogContext;
    const chapterId = selectedChapterId;

    setVideoDialogOpen(false);
    setCreatingVideoJob(true);
    toast({
      title: 'Generating your clip',
      description: "It's processing in the background. We'll let you know here when it's ready.",
    });
    try {
      if (pageRefs.current?.[targetPageId]?.save) {
        const didSave = await pageRefs.current[targetPageId].save({ silent: true });
        if (didSave === false) {
          throw new Error('Please fix the page content and save it before generating a clip.');
        }
      }

      const createdJob = await createPageClip({
        bookId,
        chapterId,
        pageId: targetPageId,
        threadId: `movies-${bookId}-${chapterId}-${targetPageId}`,
        model,
        ...(instruction && { instruction }),
        ...(quality && { quality }),
        ...(preset && { preset }),
        ...(planningModel && { planningModel }),
        ...(referenceImage && { referenceImage }),
      });

      if (createdJob?.jobId) {
        pendingClipJobsRef.current.set(createdJob.jobId, { chapterId, pageId: targetPageId });
        setPendingClipCount(pendingClipJobsRef.current.size);
      }
      queryClient.invalidateQueries({ queryKey: ['book-page-clips', user?.uid, bookId] });
      // The header's movie button reads its own summary; refresh it so it notices the new clip and polls.
      queryClient.invalidateQueries({ queryKey: ['book-movie-summaries', user?.uid] });
    } catch (error) {
      console.error('Failed to create page clip:', error);
      toast({
        title: 'Could not create page clip',
        description: error.message || 'The page video workflow could not start right now.',
        variant: 'destructive',
      });
    } finally {
      setCreatingVideoJob(false);
    }
  }, [bookId, queryClient, selectedChapterId, toast, user?.uid, videoDialogContext]);

  return {
    canCreateVideo,
    creatingVideoJob,
    clipsByPage,
    directClipStatusByPage,
    clipListStatus: pageClipsQuery.status,
    videoDialogOpen,
    setVideoDialogOpen,
    videoDialogContext,
    handleCreateVideo,
    handleConfirmVideoDialog,
  };
};
