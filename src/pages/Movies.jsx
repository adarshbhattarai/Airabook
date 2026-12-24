import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { collection, getDocs, orderBy, query } from 'firebase/firestore';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  HelpCircle,
  Clapperboard,
  Film,
  Layers3,
  Loader2,
  MessageSquare,
  PencilLine,
  PlayCircle,
  PlusCircle,
  Wand2,
  X,
} from 'lucide-react';
import AppLoader from '@/components/app/AppLoader';
import BookLibrary from '@/components/library/BookLibrary';
import BookVideos from '@/components/movies/BookVideos';
import { useMovieFormats } from '@/hooks/useMovies';
import MovieLibraryCard from '@/components/movies/MovieLibraryCard';
import MoviePreview from '@/components/movies/MoviePreview';
import PageEditor from '@/components/PageEditor';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/ui/use-toast';
import { useAuth } from '@/context/AuthContext';
import { useBookMovieSummaries } from '@/hooks/useBookMovieSummaries';
import { useLibraryBooks } from '@/hooks/useLibraryBooks';
import { firestore } from '@/lib/firebase';
import {
  createPageClip,
  getPageClip,
  listPageClipsForBook,
  renderPageClip,
  revisePageClip,
  streamPageClip,
  updatePageClipCode,
} from '@/services/videoJobsService';

const LIBRARY_PAGE_SIZE = 9;

const STATUS_STYLES = {
  QUEUED: 'bg-amber-50 text-amber-700 border-amber-200',
  GENERATING: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  DRAFTING: 'bg-amber-50 text-amber-700 border-amber-200',
  READY_REVIEW: 'bg-sky-50 text-sky-700 border-sky-200',
  READY_RENDER: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  RENDERING: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  COMPLETED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  FAILED: 'bg-rose-50 text-rose-700 border-rose-200',
};

const activeClipStatus = (status) => ['QUEUED', 'GENERATING', 'DRAFTING', 'RENDERING'].includes(status);
const isDirectClip = (job) => Boolean(job?.model && job.model !== 'manim');

const directClipTitles = {
  QUEUED: 'Video queued',
  GENERATING: 'Generating your video',
  COMPLETED: 'Video ready',
  FAILED: 'Video generation failed',
};

const stripHtml = (value = '') => String(value).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

const statusClasses = (status) => (
  `${STATUS_STYLES[status] || 'bg-app-gray-100 text-app-gray-700 border-app-gray-200'} movies-status-pill`
);

const normalizeBooks = (appUser) => {
  if (!appUser) return [];
  return (appUser.accessibleBookIds || []).map((item) => {
    if (typeof item === 'string') {
      return { bookId: item, title: 'Untitled Book', coverImage: null };
    }

    return {
      ...item,
      bookId: item.bookId,
      title: item.title || item.babyName || 'Untitled Book',
      coverImage: item.coverImage || item.coverImageUrl || null,
    };
  }).filter((item) => item.bookId);
};

const normalizeVideoErrorMessage = (message, fallback) => {
  if (!message) return fallback;
  if (/expected pattern/i.test(message) || /failed to construct 'url'/i.test(message) || /invalid url/i.test(message)) {
    return 'Movies could not reach the video service. Refresh the page and verify the Spring API URL configuration.';
  }
  return message;
};

const mergeJob = (jobs, nextJob) => {
  if (!nextJob?.jobId) return jobs;
  const existingIndex = jobs.findIndex((job) => job.jobId === nextJob.jobId);
  if (existingIndex === -1) return [nextJob, ...jobs];

  const nextJobs = [...jobs];
  nextJobs[existingIndex] = nextJob;
  return nextJobs;
};

const getPageTitle = (page = {}) => (
  page.title
  || page.pageTitle
  || page.shortNote
  || stripHtml(page.note).slice(0, 72)
  || 'Untitled page'
);

const buildPagePath = ({ bookId, chapterId, pageId }) => {
  if (!bookId) return '/books';
  const params = new URLSearchParams();
  if (chapterId) params.set('chapter', chapterId);
  if (pageId) params.set('page', pageId);
  const queryString = params.toString();
  return `/book/${bookId}${queryString ? `?${queryString}` : ''}`;
};

const latestJobsByPage = (jobs) => {
  const byPage = new Map();
  for (const job of jobs) {
    if (job?.pageId && !byPage.has(job.pageId)) byPage.set(job.pageId, job);
  }
  return byPage;
};

/** The landing grid: one page of books at a time, each of which plays its movie or offers the next step. */
const MovieLibrary = () => {
  const [scope, setScope] = useState('owned');
  const owned = useLibraryBooks({ scope: 'owned', pageSize: LIBRARY_PAGE_SIZE });
  const shared = useLibraryBooks({ scope: 'shared', pageSize: LIBRARY_PAGE_SIZE });
  const lists = { owned, shared };
  // One call for the movies of the cards on the page being shown.
  const shownBooks = lists[scope].books;
  const shownBookIds = useMemo(() => shownBooks.map((book) => book.bookId), [shownBooks]);
  const { summaries, loading } = useBookMovieSummaries(shownBookIds);
  return (
    <BookLibrary
      lists={lists}
      scope={scope}
      onScopeChange={setScope}
      pageSize={LIBRARY_PAGE_SIZE}
      gridClassName="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3"
      skeletonClassName="aspect-video"
      renderBook={(book) => <MovieLibraryCard book={book} summary={summaries[book.bookId]} summaryLoading={loading} />}
    />
  );
};

const Movies = () => {
  const { appUser, appLoading } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const books = useMemo(() => normalizeBooks(appUser), [appUser]);
  const requestedBookId = searchParams.get('bookId') || '';
  const requestedChapterId = searchParams.get('chapterId') || '';
  const requestedPageId = searchParams.get('pageId') || '';
  const requestedJobId = searchParams.get('jobId') || '';

  const [selectedBookId, setSelectedBookId] = useState(requestedBookId);
  const [selectedChapterId, setSelectedChapterId] = useState(requestedChapterId);
  const [selectedPageId, setSelectedPageId] = useState(requestedPageId);
  const [selectedJobId, setSelectedJobId] = useState(requestedJobId);
  const [selectedJob, setSelectedJob] = useState(null);
  const [jobs, setJobs] = useState([]);
  const [bookStructure, setBookStructure] = useState([]);
  const [loadingJobs, setLoadingJobs] = useState(false);
  const [loadingStructure, setLoadingStructure] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [structureError, setStructureError] = useState('');
  const [showClips, setShowClips] = useState(false);
  const videosAvailable = useMovieFormats().data?.available === true;
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [createBookId, setCreateBookId] = useState('');
  const [moviePrompt, setMoviePrompt] = useState('');
  const [revisionInstruction, setRevisionInstruction] = useState('');
  const [manimCode, setManimCode] = useState('');
  const [promptHistory, setPromptHistory] = useState([]);
  const [promptHelpOpen, setPromptHelpOpen] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(Boolean(requestedPageId || requestedJobId || searchParams.get('mode') === 'edit'));
  const [activeInspectorTab, setActiveInspectorTab] = useState('prompt');
  const [activeEditorTab, setActiveEditorTab] = useState('movie');
  const streamAbortRef = useRef(null);
  const pageStripRef = useRef(null);

  const selectedBook = books.find((book) => book.bookId === selectedBookId) || null;
  const jobByPageId = useMemo(() => latestJobsByPage(jobs), [jobs]);

  const pages = useMemo(
    () => bookStructure.flatMap((chapter) => chapter.pages.map((page) => ({ ...page, chapter }))),
    [bookStructure],
  );
  const selectedPage = pages.find((page) => page.id === selectedPageId) || null;
  const directClip = isDirectClip(selectedJob);
  const storyboardScenes = selectedJob?.storyboard?.scenes || [];
  const reviewNotes = selectedJob?.reviewNotes || [];
  const latestWarning = selectedJob?.warnings?.[0] || '';
  const movieWorkspaceTitle = stripHtml(selectedPage?.title)
    || stripHtml(selectedBook?.title)
    || 'Movie workspace';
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

  useEffect(() => () => {
    streamAbortRef.current?.abort();
  }, []);

  const handleJobUpdate = useCallback((job) => {
    if (!job?.jobId) return;
    setJobs((prev) => mergeJob(prev, job));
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

  const loadBookStructure = useCallback(async (bookId, signal) => {
    if (!bookId) {
      setBookStructure([]);
      return;
    }

    setBookStructure([]);
    setLoadingStructure(true);
    setStructureError('');
    try {
      const chaptersSnap = await getDocs(query(collection(firestore, 'books', bookId, 'chapters'), orderBy('order')));
      const chapters = await Promise.all(chaptersSnap.docs.map(async (chapterDoc, index) => {
        const chapterData = chapterDoc.data() || {};
        const pagesSnap = await getDocs(query(
          collection(firestore, 'books', bookId, 'chapters', chapterDoc.id, 'pages'),
          orderBy('order'),
        ));

        return {
          id: chapterDoc.id,
          title: chapterData.title || chapterData.name || `Chapter ${index + 1}`,
          order: chapterData.order ?? index,
          pages: pagesSnap.docs.map((pageDoc, pageIndex) => {
            const pageData = pageDoc.data() || {};
            return {
              id: pageDoc.id,
              chapterId: chapterDoc.id,
              order: pageData.order ?? pageIndex,
              title: getPageTitle(pageData),
              shortNote: pageData.shortNote || '',
              note: pageData.note || '',
              pageName: pageData.pageName || '',
              type: pageData.type || '',
              content: pageData.content || null,
              media: Array.isArray(pageData.media) ? pageData.media : [],
              embeddedMedia: Array.isArray(pageData.embeddedMedia) ? pageData.embeddedMedia : [],
            };
          }),
        };
      }));

      if (!signal.aborted) setBookStructure(chapters);
    } catch (loadError) {
      if (signal.aborted) return;
      setBookStructure([]);
      setStructureError(loadError.message || 'Could not load pages for this book.');
    } finally {
      if (!signal.aborted) setLoadingStructure(false);
    }
  }, []);

  useEffect(() => {
    if (!selectedBookId) {
      setJobs([]);
      setBookStructure([]);
      return;
    }
    const controller = new AbortController();
    loadBookStructure(selectedBookId, controller.signal);
    return () => controller.abort();
  }, [selectedBookId, loadBookStructure]);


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

  const activeJobId = jobs.find(job => activeClipStatus(job.status) && job.jobId === selectedJobId)?.jobId
    || jobs.find(job => activeClipStatus(job.status))?.jobId;

  useEffect(() => {
    if (activeJobId && selectedBookId) {
      startStream(selectedBookId, activeJobId);
      return;
    }
    streamAbortRef.current?.abort();
  }, [selectedBookId, activeJobId, startStream]);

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

  const handleOpenCreateModal = () => {
    setCreateBookId(selectedBookId || books[0]?.bookId || '');
    setCreateModalOpen(true);
  };

  const handleCreateMovie = () => {
    if (!createBookId) return;
    setCreateModalOpen(false);
    setSearchParams({ bookId: createBookId, create: 'video' });
  };

  const handleBackToLibrary = () => {
    setSearchParams({}, { replace: false });
  };

  const scrollPageStrip = (direction) => {
    const node = pageStripRef.current;
    if (!node) return;
    const amount = Math.max(280, Math.floor(node.clientWidth * 0.72));
    node.scrollBy({ left: direction * amount, behavior: 'smooth' });
  };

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

  const editing = Boolean(requestedPageId || requestedJobId || searchParams.get('mode') === 'edit');
  // A book without page clips starts with its narrated videos only, so there is one clear thing to do.
  const clipsTucked = !editing && !showClips && !error && videosAvailable && jobs.length === 0;
  const renderedCount = pages.filter(page => jobByPageId.get(page.id)?.previewUrl).length;

  if (appLoading) return <AppLoader />;

  if (!books.length) {
    return (
      <div className="px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <div
          className="movies-card mx-auto max-w-3xl rounded-[28px] border border-app-gray-200 bg-white px-8 py-12 text-center shadow-appSoft"
          data-testid="movies-empty-state"
        >
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-app-iris/10 text-app-iris">
            <Clapperboard className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-semibold text-app-gray-900">Movies will appear when you have a book</h1>
          <p className="mt-3 text-sm leading-relaxed text-app-gray-600">
            Create your first book, add page content, and then generate page clips from the Movies workspace.
          </p>
          <div className="mt-6 flex justify-center">
            <Button variant="appPrimary" onClick={() => navigate('/create-book')}>
              Create your first book
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (!selectedBookId) {
    return (
      <div className="px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <div className="mx-auto max-w-7xl space-y-8" data-testid="movies-landing-shell">
          <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h1 className="text-[28px] font-semibold leading-tight text-app-gray-900">Movie library</h1>
              <p className="mt-1 max-w-2xl text-sm leading-relaxed text-app-gray-600">
                Play a finished movie, or turn a book into a new one.
              </p>
            </div>
            <Button
              variant="appPrimary"
              onClick={handleOpenCreateModal}
              className="inline-flex items-center gap-2 text-sm"
              data-testid="movies-create-new"
            >
              <PlusCircle className="h-4 w-4" />
              Create new movie
            </Button>
          </header>

          <MovieLibrary />
        </div>

        <Dialog open={createModalOpen} onOpenChange={setCreateModalOpen}>
          <DialogContent className="max-w-2xl rounded-2xl bg-white p-6 shadow-xl" data-testid="movies-create-dialog">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-xl font-bold text-app-gray-900">
                <Clapperboard className="h-5 w-5 text-app-iris" />
                Create new movie
              </DialogTitle>
              <DialogDescription className="text-sm text-app-gray-600">
                Choose the book to make a movie from.
              </DialogDescription>
            </DialogHeader>
            <div className="mt-5 space-y-5">
              <div className="grid max-h-72 gap-2 overflow-y-auto sm:grid-cols-2">
                {books.map((book) => (
                  <button
                    key={book.bookId}
                    type="button"
                    onClick={() => setCreateBookId(book.bookId)}
                    className={[
                      'movies-selectable-card rounded-2xl border px-4 py-3 text-left transition-all',
                      createBookId === book.bookId
                        ? 'movies-selectable-card-active border-app-iris bg-app-iris/5'
                        : 'border-app-gray-100 bg-white hover:border-app-iris/20 hover:bg-app-gray-50',
                    ].join(' ')}
                  >
                    <p className="truncate text-sm font-semibold text-app-gray-900">{book.title}</p>
                    <p className="mt-1 text-xs text-app-gray-600">Book movie workspace</p>
                  </button>
                ))}
              </div>
              <div className="space-y-2">
                <Label htmlFor="movies-create-prompt">Movie prompt</Label>
                <Textarea
                  id="movies-create-prompt"
                  value={moviePrompt}
                  onChange={(event) => setMoviePrompt(event.target.value)}
                  placeholder="Example: Use calm pacing, simple diagrams, and minimal on-screen text."
                  className="movies-input min-h-[120px]"
                />
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-3">
              <Button variant="outline" onClick={() => setCreateModalOpen(false)}>Cancel</Button>
              <Button variant="appPrimary" onClick={handleCreateMovie} disabled={!createBookId}>
                Open movie workspace
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  return (
    <div className="px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <div className="mx-auto max-w-[1400px] space-y-5" data-testid="movies-workspace-shell">
        {clipsTucked && (
          <div>
            <button type="button" onClick={handleBackToLibrary} className="inline-flex items-center gap-1 text-xs font-medium text-app-gray-600 hover:text-app-iris"><ChevronLeft size={14} />Movie library</button>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight text-app-gray-900 sm:text-3xl">{selectedBook?.title || 'Movie'}</h1>
          </div>
        )}
        {!editing && (
          <BookVideos
            bookId={selectedBookId}
            bookTitle={selectedBook?.title}
            instruction={moviePrompt}
            creating={searchParams.get('create') === 'video'}
            onCreatingChange={setCreatingVideo}
            onUnavailable={openClipEditor}
          />
        )}
        {clipsTucked && (
          <section className="movies-card flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-app-gray-100 bg-white p-5 shadow-appSoft" data-testid="movies-clips-tucked">
            <div>
              <h2 className="text-sm font-semibold text-app-gray-900">Clip of one page</h2>
              <p className="text-sm text-app-gray-600">Pick a page and make a single clip from it.</p>
            </div>
            <Button variant="outline" size="sm" onClick={() => setShowClips(true)} data-testid="movies-show-clips">Choose a page</Button>
          </section>
        )}
        {!clipsTucked && <section className="movies-card rounded-2xl border border-app-gray-100 bg-white p-5 shadow-appSoft" data-testid="movies-preview-panel">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <button onClick={handleBackToLibrary} className="inline-flex items-center gap-1 text-xs font-medium text-app-gray-600 hover:text-app-iris"><ChevronLeft size={14} />Movie library</button>
              <h1 className="mt-2 text-2xl font-semibold tracking-tight text-app-gray-900 sm:text-3xl">
                {editing ? movieWorkspaceTitle : selectedBook?.title || 'Movie'}
              </h1>
              <p className="mt-1 text-sm text-app-gray-600">{editing ? `Clip editor · ${selectedBook?.title || 'Book movie'}` : `${renderedCount} of ${pages.length} clips rendered`}</p>
            </div>
            <div className="flex flex-wrap gap-2" data-testid="movies-editor-tabs">
              {editing ? <Button variant="outline" data-testid="movies-tab-movie" onClick={() => setSearchParams({ bookId: selectedBookId })}><Film className="mr-2 h-4 w-4" />Movie preview</Button>
                : <Button variant="appPrimary" data-testid="movies-tab-prompt" disabled={!pages.length || loadingJobs} onClick={() => handleSelectPage(pages[0].chapterId, pages[0].id)}><PencilLine className="mr-2 h-4 w-4" />Edit clips</Button>}
            </div>
          </div>

          {error ? <div className="movies-feedback-error mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div> : null}
          {editing && selectedJob?.latestError ? <div className="movies-feedback-error mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{selectedJob.latestError}</div> : null}
          {editing && latestWarning ? <div className="movies-feedback-warning mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700">{latestWarning}</div> : null}

          {!editing ? <div className="mt-5"><MoviePreview key={selectedBookId} pages={pages} jobsByPage={jobByPageId} cover={selectedBook?.coverImage} loading={loadingJobs || loadingStructure} onEdit={handleSelectPage} /></div> : <>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <Button
              variant={inspectorOpen && activeInspectorTab === 'prompt' ? 'appPrimary' : 'outline'}
              onClick={() => {
                setInspectorOpen(true);
                setActiveInspectorTab('prompt');
              }}
              data-testid="movies-tab-prompt"
            >
              <MessageSquare className="mr-2 h-4 w-4" />
              Clip settings
            </Button>
            <div className="flex rounded-2xl border border-app-gray-100 bg-app-gray-50 p-1">
              {[
                { id: 'movie', label: 'Clip', icon: Film },
                { id: 'page', label: 'Source page', icon: BookOpen },
              ].map((tab) => {
                const Icon = tab.icon;
                const active = activeEditorTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    data-testid={`movies-editor-${tab.id}`}
                    onClick={() => setActiveEditorTab(tab.id)}
                    className={[
                      'inline-flex min-w-[112px] items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-all',
                      active ? 'bg-white text-app-iris shadow-sm' : 'text-app-gray-600 hover:text-app-gray-900',
                    ].join(' ')}
                  >
                    <Icon className="h-4 w-4" />
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className={['mt-5 grid items-start gap-5', inspectorOpen ? 'lg:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_360px]' : 'grid-cols-1'].join(' ')}>
            <div className="min-w-0">
              {activeEditorTab === 'movie' ? (
                selectedJob?.previewUrl ? (
                  <div className="movies-code-panel overflow-hidden rounded-[24px] border border-app-gray-100 bg-app-gray-950 p-3 shadow-inner">
                    <video key={selectedJob.previewUrl} src={selectedJob.previewUrl} data-testid="movies-video-preview" controls className="aspect-video w-full rounded-[18px] bg-black" />
                  </div>
                ) : (
                  <div className="movies-empty-panel rounded-[24px] border border-dashed border-app-gray-200 bg-app-gray-50 px-6 py-16 text-center">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-app-iris/10 text-app-iris">
                      {activeClipStatus(selectedJob?.status) ? <Loader2 className="h-6 w-6 animate-spin" /> : <Film className="h-6 w-6" />}
                    </div>
                    <p className="mt-4 text-sm font-medium text-app-gray-900" role="status">
                      {directClip ? directClipTitles[selectedJob.status] : selectedJob?.status === 'RENDERING' ? 'Rendering is in progress' : 'No preview yet'}
                    </p>
                    {!directClip && (
                      <p className="mt-2 text-xs text-app-gray-600">
                        {selectedJob ? 'Use Render clip on the right to build the updated video.' : 'Open Clip settings to generate the first draft for this page.'}
                      </p>
                    )}
                  </div>
                )
              ) : selectedPage ? (
                <div className="overflow-hidden rounded-[24px] border border-app-gray-100 bg-app-gray-50 p-4">
                  <PageEditor
                    bookId={selectedBookId}
                    chapterId={selectedChapterId}
                    page={selectedPage}
                    pageIndex={0}
                    totalPages={1}
                    pages={[selectedPage]}
                    chapterTitle={selectedPage?.chapter?.title || ''}
                    layoutMode="standard"
                    standardPageHeightPx={720}
                    readOnly
                    canUploadMedia={false}
                    canCreateVideo={false}
                  />
                </div>
              ) : (
                <div className="movies-empty-panel rounded-[24px] border border-dashed border-app-gray-200 bg-app-gray-50 px-6 py-16 text-center">
                  <BookOpen className="mx-auto h-6 w-6 text-app-iris" />
                  <p className="mt-4 text-sm font-medium text-app-gray-900">No page selected</p>
                  <p className="mt-2 text-xs text-app-gray-600">Choose a page from the strip below to preview it here.</p>
                </div>
              )}
            </div>

            {inspectorOpen && directClip ? (
              <aside className="movies-card-soft rounded-[24px] border border-app-gray-100 bg-app-gray-50 p-4" data-testid="movies-direct-clip">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-sm font-semibold text-app-gray-900">{selectedJob.model === 'veo' ? 'Google Veo' : selectedJob.model}</h2>
                  <span className={`rounded-full border px-2 py-1 text-xs ${statusClasses(selectedJob.status)}`}>
                    {directClipTitles[selectedJob.status]}
                  </span>
                </div>
                {selectedJob.instruction && <p className="mt-3 text-sm text-app-gray-600">{selectedJob.instruction}</p>}
                <Button variant="ghost" onClick={() => navigate(buildPagePath({ bookId: selectedBookId, chapterId: selectedChapterId, pageId: selectedPageId }))} className="mt-3 w-full">
                  Open page in book
                </Button>
              </aside>
            ) : inspectorOpen ? (
              <aside className="movies-card-soft overflow-hidden rounded-[24px] border border-app-gray-100 bg-app-gray-50 shadow-appSoft" data-testid="movies-right-inspector">
                <div className="flex items-center gap-1 border-b border-app-gray-100 p-2">
                  {[
                    { id: 'prompt', label: 'Edit draft', icon: MessageSquare },
                    ...(selectedJob?.manimCode ? [{ id: 'code', label: 'Code', icon: PencilLine }] : []),
                    { id: 'render', label: 'Render clip', icon: PlayCircle },
                  ].map((tab) => {
                    const Icon = tab.icon;
                    const active = activeInspectorTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveInspectorTab(tab.id)}
                        data-testid={`movies-inspector-${tab.id}`}
                        className={[
                          'inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold transition-all',
                          active ? 'bg-white text-app-iris shadow-sm' : 'text-app-gray-600 hover:text-app-gray-900',
                        ].join(' ')}
                      >
                        <Icon className="h-4 w-4" />
                        {tab.label}
                      </button>
                    );
                  })}
                  <button type="button" onClick={() => setInspectorOpen(false)} aria-label="Close prompt panel" className="rounded-xl p-2 text-app-gray-500 transition hover:bg-white hover:text-app-gray-900">
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {activeInspectorTab === 'code' && selectedJob?.manimCode ? (
                  <div className="p-4">
                    <Label htmlFor="movies-manim-code">Manim Python code</Label>
                    <Textarea
                      id="movies-manim-code"
                      value={manimCode}
                      onChange={(event) => setManimCode(event.target.value)}
                      className="movies-input mt-3 min-h-[320px] resize-y font-mono text-xs"
                      maxLength={60000}
                      spellCheck={false}
                    />
                    <Button variant="appPrimary" onClick={handleSaveCode} className="mt-3 w-full"
                      disabled={submitting || activeClipStatus(selectedJob.status) || !manimCode.trim() || manimCode === selectedJob.manimCode}>
                      Save code
                    </Button>
                  </div>
                ) : activeInspectorTab === 'prompt' ? (
                  <div className="p-4">
                    <div className="flex items-center gap-2">
                      <h2 className="text-sm font-semibold text-app-gray-900">What would you like to update?</h2>
                      <button
                        type="button"
                        aria-label="Prompt help"
                        aria-expanded={promptHelpOpen}
                        onClick={() => setPromptHelpOpen((open) => !open)}
                        className="rounded-full text-app-gray-500 transition hover:text-app-iris"
                      >
                        <HelpCircle className="h-4 w-4" />
                      </button>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-app-gray-600">Send one clear instruction, then render the new draft to see it in the movie.</p>
                    {promptHelpOpen ? (
                      <div className="mt-3 rounded-2xl border border-app-iris/20 bg-app-iris/5 px-3 py-2 text-xs leading-relaxed text-app-gray-700" role="note">
                        Describe one visual, pacing, text, or animation change. Airabook will revise the current clip draft without needing a second prompt field.
                      </div>
                    ) : null}

                    {promptHistory.length ? (
                      <div className="mt-4 max-h-40 space-y-2 overflow-y-auto" aria-label="Recent clip instructions">
                        {promptHistory.slice(-3).map((instruction, index) => (
                          <div key={`${instruction}-${index}`} className="ml-6 rounded-2xl rounded-br-md bg-app-iris px-3 py-2 text-xs leading-relaxed text-white">
                            {instruction}
                          </div>
                        ))}
                      </div>
                    ) : null}

                    <Label htmlFor="movies-page-prompt" className="sr-only">Clip instruction</Label>
                    <Textarea
                      id="movies-page-prompt"
                      value={revisionInstruction}
                      onChange={(event) => setRevisionInstruction(event.target.value)}
                      placeholder="Example: Slow down the title animation and make the labels easier to read."
                      className="movies-input mt-4 min-h-[150px] resize-none"
                      data-testid="movies-revision-input"
                    />
                    {selectedJob ? (
                      <Button variant="appPrimary" onClick={handleRevise} disabled={submitting || activeClipStatus(selectedJob.status) || !revisionInstruction.trim()} data-testid="movies-revision-submit" className="mt-3 w-full">
                        {submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Wand2 className="mr-2 h-4 w-4" />}
                        Update clip draft
                      </Button>
                    ) : (
                      <Button variant="appPrimary" onClick={handleCreateClip} disabled={loadingJobs || submitting || !selectedBookId || !selectedChapterId || !selectedPageId} data-testid="movies-generate-page-clip" className="mt-3 w-full">
                        {submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Clapperboard className="mr-2 h-4 w-4" />}
                        Generate page clip
                      </Button>
                    )}
                    <Button variant="ghost" onClick={() => navigate(buildPagePath({ bookId: selectedBookId, chapterId: selectedChapterId, pageId: selectedPageId }))} disabled={!selectedBookId} className="mt-2 w-full">
                      Open page in book
                    </Button>
                  </div>
                ) : (
                  <div className="p-4">
                    <div className="flex items-center gap-2">
                      <PlayCircle className="h-4 w-4 text-app-iris" />
                      <h2 className="text-sm font-semibold text-app-gray-900">Render the latest changes</h2>
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-app-gray-600">Rendering may take a while. Live status stays here, and the updated video appears in the middle when it is ready.</p>
                    <div className="mt-4 rounded-2xl border border-app-gray-100 bg-white p-3">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-app-gray-500">Current draft</p>
                      <div className="mt-2 flex items-center justify-between gap-3">
                        <span className="text-sm font-medium text-app-gray-900">{selectedJob ? 'Clip status' : 'No clip draft yet'}</span>
                        {selectedJob ? <span className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-medium ${statusClasses(selectedJob.status)}`}>{selectedJob.status}</span> : null}
                      </div>
                    </div>
                    <Button variant="appPrimary" onClick={handleRender} disabled={submitting || !selectedJobId || activeClipStatus(selectedJob?.status)} data-testid="movies-render-button" className="mt-4 w-full">
                      {selectedJob?.status === 'RENDERING' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <PlayCircle className="mr-2 h-4 w-4" />}
                      {selectedJob?.status === 'RENDERING' ? 'Rendering clip…' : selectedJob?.previewUrl ? 'Re-render clip' : 'Render clip'}
                    </Button>
                    {selectedJob?.previewUrl ? <p className="mt-3 text-center text-xs text-emerald-700">A rendered preview is available in the movie player.</p> : null}
                  </div>
                )}
              </aside>
            ) : null}
          </div>
          </>}
        </section>}

        {!clipsTucked && <section className="movies-card rounded-2xl border border-app-gray-100 bg-white p-4 shadow-appSoft" data-testid="movies-page-strip" aria-busy={loadingJobs || loadingStructure}>
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Film className="h-4 w-4 text-app-iris" />
              <h2 className="text-sm font-semibold text-app-gray-900">Clip sequence</h2>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="icon" onClick={() => scrollPageStrip(-1)} aria-label="Scroll pages left" data-testid="movies-pages-left">
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button variant="outline" size="icon" onClick={() => scrollPageStrip(1)} aria-label="Scroll pages right" data-testid="movies-pages-right">
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
          {structureError ? <div className="movies-feedback-error mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{structureError}</div> : null}
          <div ref={pageStripRef} className="mt-4 flex gap-3 overflow-x-auto pb-2">
            {pages.map((page, pageIndex) => {
              const chapter = page.chapter;
              const pageJob = jobByPageId.get(page.id);
              const active = editing && page.id === selectedPageId;
              return (
                <button
                  key={`${chapter.id}-${page.id}`}
                  type="button"
                  aria-label={`Edit clip ${pageIndex + 1}, ${page.title}`}
                  aria-pressed={active}
                  onClick={() => handleSelectPage(chapter.id, page.id)}
                  className={[
                    'movies-selectable-card w-48 shrink-0 overflow-hidden rounded-xl border p-2 text-left transition-all',
                    active ? 'movies-selectable-card-active border-app-iris bg-app-iris/5' : 'border-app-gray-100 bg-white hover:border-app-iris/20 hover:bg-app-gray-50',
                  ].join(' ')}
                >
                  <div className="relative mb-2 flex aspect-video items-center justify-center overflow-hidden rounded-lg bg-gradient-to-br from-[#242438] to-[#514767] text-violet-200">
                    {pageJob?.previewUrl ? <PlayCircle size={22} /> : <Clapperboard size={22} />}
                    <span className="absolute bottom-1.5 left-1.5 rounded bg-black/70 px-1.5 py-0.5 font-mono text-[10px] text-white">{String(pageIndex + 1).padStart(2, '0')}</span>
                  </div>
                  <p className="truncate text-[11px] font-semibold uppercase tracking-wide text-app-gray-600">{chapter.title}</p>
                  <p className="mt-2 truncate text-sm font-semibold text-app-gray-900">{page.title || `Page ${pageIndex + 1}`}</p>
                  <p className="mt-1 text-xs text-app-gray-600">{pageJob?.previewUrl ? 'Rendered preview' : isDirectClip(pageJob) ? directClipTitles[pageJob.status] : pageJob ? 'Clip draft' : 'Awaiting draft'}</p>
                  {pageJob ? <span className={`mt-3 inline-flex rounded-full border px-2 py-0.5 text-[10px] font-medium ${statusClasses(pageJob.status)}`}>{pageJob.status}</span> : null}
                </button>
              );
            })}
            {pages.length === 0 && !loadingStructure ? (
              <div className="movies-empty-panel min-w-full rounded-2xl border border-dashed border-app-gray-200 bg-app-gray-50 px-4 py-8 text-center text-sm text-app-gray-600">
                No saved pages were found for this book.
              </div>
            ) : null}
          </div>
        </section>}

        {editing && !directClip && <section className="grid gap-4 lg:grid-cols-2">
          <div className="movies-card-soft rounded-2xl border border-app-gray-100 bg-app-gray-50 p-4">
            <div className="flex items-center gap-2">
              <Layers3 className="h-4 w-4 text-app-iris" />
              <h3 className="text-sm font-semibold text-app-gray-900">Storyboard</h3>
            </div>
            <div className="mt-4 space-y-3">
              {storyboardScenes.length > 0 ? storyboardScenes.map((scene, index) => (
                <div key={scene.sceneId || index} className="movies-card-soft rounded-2xl border border-app-gray-100 bg-white p-3">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-sm font-semibold text-app-gray-900">{scene.sceneId || `Scene ${index + 1}`}</p>
                    <span className="text-[11px] font-medium text-app-gray-500">{scene.estimatedSeconds || 0}s</span>
                  </div>
                  <p className="mt-2 text-sm text-app-gray-700">{scene.purpose || scene.visualGoal || 'Scene plan'}</p>
                </div>
              )) : <p className="text-sm text-app-gray-600">The storyboard for this page clip has not been generated yet.</p>}
            </div>
          </div>

          <div className="movies-card-soft rounded-2xl border border-app-gray-100 bg-app-gray-50 p-4">
            <div className="flex items-center gap-2">
              <PencilLine className="h-4 w-4 text-app-iris" />
              <h3 className="text-sm font-semibold text-app-gray-900">Review notes</h3>
            </div>
            <div className="mt-4 space-y-2">
              {reviewNotes.length > 0 ? reviewNotes.slice(0, 4).map((note, index) => (
                <div key={`${note.location || 'note'}-${index}`} className="rounded-2xl border border-app-gray-100 bg-white px-3 py-3">
                  <p className="text-sm text-app-gray-700">{note.issue || note.suggestedFix || 'No review issue captured.'}</p>
                </div>
              )) : <p className="text-sm text-app-gray-600">Render-safety review notes will appear after code generation.</p>}
            </div>
          </div>
        </section>}
      </div>
    </div>
  );
};

export default Movies;
