import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useBookStructure } from '@/components/movies/useBookStructure';
import { useClipStream } from '@/components/movies/useClipStream';
import { isDirectClip, latestJobsByPage, mergeJob, normalizeVideoErrorMessage } from '@/lib/movieClips';
import { listPageClipsForBook } from '@/services/videoJobsService';

/** The book, page and clip that the address asks for, with the clips of the book and the open editor panels. */
export function useMovieWorkspace(books) {
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedBookId = searchParams.get('bookId') || '';
  const requestedChapterId = searchParams.get('chapterId') || '';
  const requestedPageId = searchParams.get('pageId') || '';
  const requestedJobId = searchParams.get('jobId') || '';
  const editing = Boolean(requestedPageId || requestedJobId || searchParams.get('mode') === 'edit');

  const [selectedBookId, setSelectedBookId] = useState(requestedBookId);
  const [selectedChapterId, setSelectedChapterId] = useState(requestedChapterId);
  const [selectedPageId, setSelectedPageId] = useState(requestedPageId);
  const [selectedJobId, setSelectedJobId] = useState(requestedJobId);
  const [selectedJob, setSelectedJob] = useState(null);
  const [jobs, setJobs] = useState([]);
  const [loadingJobs, setLoadingJobs] = useState(false);
  const [error, setError] = useState('');
  const [revisionInstruction, setRevisionInstruction] = useState('');
  const [manimCode, setManimCode] = useState('');
  const [promptHistory, setPromptHistory] = useState([]);
  const [promptHelpOpen, setPromptHelpOpen] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(editing);
  const [activeInspectorTab, setActiveInspectorTab] = useState('prompt');
  const [activeEditorTab, setActiveEditorTab] = useState('movie');
  const { bookStructure, loadingStructure, structureError } = useBookStructure(selectedBookId);

  const selectedBook = books.find((book) => book.bookId === selectedBookId) || null;
  const jobByPageId = useMemo(() => latestJobsByPage(jobs), [jobs]);

  const pages = useMemo(
    () => bookStructure.flatMap((chapter) => chapter.pages.map((page) => ({ ...page, chapter }))),
    [bookStructure],
  );
  const selectedPage = pages.find((page) => page.id === selectedPageId) || null;
  const directClip = isDirectClip(selectedJob);

  useEffect(() => {
    if (!requestedBookId) {
      // The next book opened to edit starts with its prompt panel open and empty.
      setInspectorOpen(true);
      setActiveInspectorTab('prompt');
      setActiveEditorTab('movie');
      setRevisionInstruction('');
      setPromptHistory([]);
      setSelectedBookId('');
      setSelectedChapterId('');
      setSelectedPageId('');
      setSelectedJobId('');
      setSelectedJob(null);
      return;
    }
    if (books.length && !books.some((book) => book.bookId === requestedBookId)) return;
    setSelectedBookId(requestedBookId);
    setSelectedChapterId(requestedChapterId);
    setSelectedPageId(requestedPageId);
    setSelectedJobId(requestedJobId);
  }, [books, requestedBookId, requestedChapterId, requestedJobId, requestedPageId]);

  const handleJobUpdate = useCallback((job) => {
    if (!job?.jobId) return;
    setJobs((prev) => mergeJob(prev, job));
  }, []);

  useEffect(() => {
    let active = true;
    setJobs([]);
    setError('');
    if (!selectedBookId) return;
    setLoadingJobs(true);
    listPageClipsForBook(selectedBookId).then(nextJobs => {
      if (active) setJobs(nextJobs);
    }).catch(loadError => {
      if (active) setError(normalizeVideoErrorMessage(loadError.message, 'Could not load movie clips.'));
    }).finally(() => {
      if (active) setLoadingJobs(false);
    });
    return () => { active = false; };
  }, [selectedBookId]);

  useEffect(() => {
    if (!bookStructure.length) return;
    const hasSelectedPage = selectedPageId
      && bookStructure.some((chapter) => chapter.pages.some((page) => page.id === selectedPageId));
    if (hasSelectedPage) return;
    const firstChapter = bookStructure.find(chapter => chapter.pages.length);
    if (firstChapter) {
      setSelectedChapterId(firstChapter.id);
      setSelectedPageId(firstChapter.pages[0].id);
    }
  }, [bookStructure, selectedPageId]);

  useEffect(() => {
    const matchingJob = jobs.find(job => job.jobId === selectedJobId)
      || jobByPageId.get(selectedPageId) || null;
    if (requestedJobId && !requestedPageId && matchingJob) {
      setSelectedPageId(matchingJob.pageId);
      setSelectedChapterId(matchingJob.chapterId);
    }
    if (matchingJob && !selectedJobId) setSelectedJobId(matchingJob.jobId);
    setSelectedJob(matchingJob);
  }, [jobs, selectedJobId, jobByPageId, selectedPageId, requestedJobId, requestedPageId]);

  useEffect(() => {
    if (selectedJob?.previewUrl) {
      setActiveEditorTab('movie');
    }
  }, [selectedJob?.jobId, selectedJob?.previewUrl]);

  useEffect(() => {
    setManimCode(selectedJob?.manimCode || '');
  }, [selectedJob?.jobId, selectedJob?.currentRevisionId, selectedJob?.manimCode]);

  useClipStream({ bookId: selectedBookId, jobs, selectedJobId, onJob: handleJobUpdate });

  const handleSelectPage = (chapterId, pageId) => {
    window.scrollTo({ top: 0 });
    const pageJob = jobByPageId.get(pageId) || null;
    setSelectedChapterId(chapterId);
    setSelectedPageId(pageId);
    setSelectedJobId(pageJob?.jobId || '');
    setSelectedJob(pageJob);
    setRevisionInstruction('');
    setPromptHistory([]);
    setActiveEditorTab('movie');
    setInspectorOpen(true);
    setActiveInspectorTab('prompt');
    setSearchParams({
      bookId: selectedBookId,
      chapterId,
      pageId,
      ...(pageJob?.jobId ? { jobId: pageJob.jobId } : {}),
    }, { replace: true });
  };

  const setCreatingVideo = (open) => {
    setSearchParams({ bookId: selectedBookId, ...(open ? { create: 'video' } : {}) }, { replace: true });
  };

  /** An account without movies still makes clips page by page. */
  const openClipEditor = useCallback(() => {
    setInspectorOpen(true);
    setSearchParams({ bookId: requestedBookId, mode: 'edit' }, { replace: true });
  }, [requestedBookId, setSearchParams]);

  const handleBackToLibrary = () => {
    setSearchParams({}, { replace: false });
  };

  return {
    searchParams, setSearchParams, editing,
    selectedBookId, selectedChapterId, selectedPageId, selectedJobId, setSelectedJobId,
    selectedBook, selectedPage, selectedJob, setSelectedJob, directClip,
    jobs, jobByPageId, pages, loadingJobs, loadingStructure, error, structureError,
    revisionInstruction, setRevisionInstruction, manimCode, setManimCode, promptHistory, setPromptHistory,
    inspectorOpen, setInspectorOpen, activeInspectorTab, setActiveInspectorTab, activeEditorTab, setActiveEditorTab,
    promptHelpOpen, setPromptHelpOpen, handleJobUpdate, handleSelectPage, setCreatingVideo, openClipEditor, handleBackToLibrary,
  };
}
