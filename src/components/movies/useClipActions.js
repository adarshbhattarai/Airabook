import { useState } from 'react';
import { useToast } from '@/components/ui/use-toast';
import { normalizeVideoErrorMessage } from '@/lib/movieClips';
import { createPageClip, renderPageClip, revisePageClip, updatePageClipCode } from '@/services/videoJobsService';

/** Making, changing and rendering the clip of the page that is open. */
export function useClipActions(workspace, moviePrompt) {
  const { toast } = useToast();
  const [submitting, setSubmitting] = useState(false);
  const {
    selectedBookId, selectedChapterId, selectedPageId, selectedJobId, setSelectedJobId, selectedPage, selectedJob, setSelectedJob,
    directClip, revisionInstruction, setRevisionInstruction, manimCode, setPromptHistory,
    setInspectorOpen, setActiveInspectorTab, setActiveEditorTab, setSearchParams, handleJobUpdate,
  } = workspace;

  const handleCreateClip = async () => {
    if (!selectedBookId || !selectedChapterId || !selectedPageId) {
      toast({
        title: 'Select a page first',
        description: 'A page clip needs a book, chapter, and page before it can be generated.',
        variant: 'destructive',
      });
      return;
    }

    setSubmitting(true);
    try {
      const fallbackInstruction = selectedPage
        ? `Create a silent page clip for "${selectedPage.title}".`
        : 'Create a silent page clip for this page.';
      const createdJob = await createPageClip({
        bookId: selectedBookId,
        chapterId: selectedChapterId,
        pageId: selectedPageId,
        threadId: `movies-${selectedBookId}-${selectedChapterId}-${selectedPageId}`,
        instruction: revisionInstruction.trim() || moviePrompt.trim() || fallbackInstruction,
      });
      handleJobUpdate(createdJob);
      setSelectedJobId(createdJob.jobId);
      setSelectedJob(createdJob);
      setPromptHistory((history) => [...history, revisionInstruction.trim() || moviePrompt.trim() || fallbackInstruction]);
      setRevisionInstruction('');
      setActiveEditorTab('movie');
      setInspectorOpen(true);
      setActiveInspectorTab('render');
      setSearchParams({
        bookId: selectedBookId,
        chapterId: selectedChapterId,
        pageId: selectedPageId,
        jobId: createdJob.jobId,
      }, { replace: true });
      toast({
        title: 'Page clip created',
        description: 'The clip draft will be ready for review and render shortly.',
      });
    } catch (createError) {
      toast({
        title: 'Could not create page clip',
        description: normalizeVideoErrorMessage(createError.message, 'The page video workflow could not start right now.'),
        variant: 'destructive',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleRevise = async () => {
    if (directClip || !selectedBookId || !selectedJobId || !revisionInstruction.trim()) return;

    const submittedInstruction = revisionInstruction.trim();
    setSubmitting(true);
    try {
      const revisedJob = await revisePageClip({
        bookId: selectedBookId,
        jobId: selectedJobId,
        instruction: submittedInstruction,
      });
      handleJobUpdate(revisedJob);
      setSelectedJobId(revisedJob.jobId);
      setPromptHistory((history) => [...history, submittedInstruction]);
      setRevisionInstruction('');
      setActiveInspectorTab('render');
      toast({
        title: 'Clip revised',
        description: 'The Manim draft is being updated.',
      });
    } catch (reviseError) {
      toast({
        title: 'Revision failed',
        description: normalizeVideoErrorMessage(reviseError.message, 'Could not revise this page clip.'),
        variant: 'destructive',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveCode = async () => {
    if (directClip || !selectedJob?.manimCode || !manimCode.trim()) return;

    setSubmitting(true);
    try {
      const revisedJob = await updatePageClipCode({
        bookId: selectedBookId,
        jobId: selectedJob.jobId,
        manimCode,
      });
      handleJobUpdate(revisedJob);
      setActiveInspectorTab('render');
      toast({ title: 'Manim code saved', description: 'Render the updated draft to generate a preview.' });
    } catch (saveError) {
      toast({
        title: 'Could not save the Manim code',
        description: normalizeVideoErrorMessage(saveError.message, 'Try saving the code again.'),
        variant: 'destructive',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleRender = async () => {
    if (directClip || !selectedBookId || !selectedJobId) return;

    setSubmitting(true);
    try {
      const renderingJob = await renderPageClip({
        bookId: selectedBookId,
        jobId: selectedJobId,
        quality: selectedJob?.lastRenderQuality || 'medium',
      });
      handleJobUpdate(renderingJob);
      toast({
        title: 'Render started',
        description: 'The Manim runner is building the latest page clip now.',
      });
    } catch (renderError) {
      toast({
        title: 'Render failed',
        description: normalizeVideoErrorMessage(renderError.message, 'Could not start rendering this page clip.'),
        variant: 'destructive',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return { submitting, handleCreateClip, handleRevise, handleSaveCode, handleRender };
}
