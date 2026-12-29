import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import {
  doc, getDoc, collection, getDocs, query, orderBy, onSnapshot
} from 'firebase/firestore';
import { firestore } from '@/lib/firebase';
import { useAuth } from '@/context/AuthContext';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/use-toast';
import { DragDropContext } from 'react-beautiful-dnd';
import { Loader2 } from 'lucide-react';
import FocusModeBar from '@/components/editor/FocusModeBar';
import EditBookModal from '@/components/EditBookModal';
import BookHeader from '@/components/editor/BookHeader';
import BookLoading from '@/components/editor/BookLoading';
import ChapterOverview from '@/components/editor/ChapterOverview';
import ChapterSidebar from '@/components/editor/ChapterSidebar';
import CoAuthorsDialog from '@/components/editor/CoAuthorsDialog';
import SaveTitleDialog from '@/components/editor/SaveTitleDialog';
import PageEditor from '@/components/PageEditor';
import ChatPanel from '@/components/ChatPanel';
import PublishDialog from '@/components/publish/PublishDialog';
import ConfirmationModal from '@/components/app/ConfirmationModal';
import { useAddPage } from '@/hooks/editor/useAddPage';
import { useChapterTitleEditing } from '@/hooks/editor/useChapterTitleEditing';
import { useCoAuthors } from '@/hooks/editor/useCoAuthors';
import { useCreateChapter } from '@/hooks/editor/useCreateChapter';
import { useFocusMode } from '@/hooks/editor/useFocusMode';
import { useDeleteFromBook } from '@/hooks/editor/useDeleteFromBook';
import { usePageClips } from '@/hooks/editor/usePageClips';
import { usePageDrag } from '@/hooks/editor/usePageDrag';
import { usePageNameEditing } from '@/hooks/editor/usePageNameEditing';
import { useSidebarResize } from '@/hooks/editor/useSidebarResize';
import { usePaginationReflow } from '@/hooks/usePaginationReflow';
import { useBookDetailState } from '@/hooks/useBookDetailState';
import { useWritingPreferences } from '@/hooks/useWritingPreferences';
import {
  compareOrder, focusWithRetry, isBlocksEmpty, mergePersistedAndTempPagesNow,
} from '@/lib/bookPages';
import { getPageWritingText } from '@/lib/pageWritingStats';
import {
  getNewOrderBetween,
  stripHtml
} from '@/lib/pageUtils';
import ManimVideoDialog from '@/components/ManimVideoDialog';
import { useBookFont } from '@/hooks/useBookFont';

// PageEditor and ChatPanel are imported from separate files

// ======================
// BookDetail Component (Main Orchestrator)
// ======================
// NOTE: The large inline PageEditor and ChatPanel components have been extracted.
// PageEditor -> src/components/PageEditor/index.jsx
// ChatPanel -> src/components/ChatPanel.jsx

// The writing assistant opens by itself from this window width: the icon menu, chapter list and assistant take
// 690px, and the rest is a comfortable line of text or a whole sheet of paper at full size.
const ASSISTANT_AUTO_OPEN_WIDTH = { standard: 1360, a4: 1540, scrapbook: 1700 };

const BookDetail = () => {
  useBookFont();
  const { bookId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();

  // ---------------------------------------------------------------------------
  // ⚡ OPTIMIZATION 1: Synchronous State Initialization
  // ---------------------------------------------------------------------------
  const [book, setBook] = useState(() => location.state?.prefetchedBook || null);
  const isOwner = book?.ownerId === user?.uid || book?.members?.[user?.uid] === 'Owner';
  const isCoAuthor = book?.members?.[user?.uid] === 'Co-author';
  const canEdit = isOwner || isCoAuthor;
  const { lengthGuideTarget, setLengthGuideTarget } = useWritingPreferences(bookId);
  const [chapters, setChapters] = useState(() => location.state?.prefetchedChapters || []);
  const [loading, setLoading] = useState(() => !location.state?.prefetchedBook);
  const [selectedChapterId, setSelectedChapterId] = useState(() => {
    if (location.state?.prefetchedChapters?.length > 0) {
      return location.state.prefetchedChapters[0].id;
    }
    return null;
  });
  const [expandedChapters, setExpandedChapters] = useState(() => {
    if (location.state?.prefetchedChapters?.length > 0) {
      return new Set([location.state.prefetchedChapters[0].id]);
    }
    return new Set();
  });
  const [pages, setPages] = useState([]);
  const selectedChapterIdRef = useRef(selectedChapterId);
  selectedChapterIdRef.current = selectedChapterId;
  const pagesStateRef = useRef(pages);
  pagesStateRef.current = pages;
  const [selectedPageId, setSelectedPageId] = useState(null);
  const [assistantRequest, setAssistantRequest] = useState(null);
  const openWritingAssistant = (tab = 'chat') => setAssistantRequest({ tab, token: Date.now() });
  const isForcedReadRoute = location.pathname.endsWith('/view');
  const [viewMode, setViewMode] = useState(() => (isForcedReadRoute ? 'pages' : 'chapter')); // 'chapter' or 'pages'
  const focusedChapterIdFromQuery = useMemo(() => {
    const value = new URLSearchParams(location.search).get('chapter');
    return value || null;
  }, [location.search]);
  const focusedPageIdFromQuery = useMemo(() => {
    const value = new URLSearchParams(location.search).get('page');
    return value || null;
  }, [location.search]);
  const navigateToChapter = useCallback((chapterId) => {
    const query = new URLSearchParams(location.search);
    query.set('chapter', chapterId);
    query.delete('page');
    navigate(`${location.pathname}?${query.toString()}`, { replace: true });
  }, [location.pathname, location.search, navigate]);
  const lastAppliedChapterQueryRef = useRef(null);
  const showGlobalPagesFooter = false;

  // UI States
  const isDraggingPageRef = useRef(false);
  const [isChapterSwitching, setIsChapterSwitching] = useState(false);

  const sidebar = useSidebarResize();

  const {
    pageDrafts,
    setPageDrafts,
    publishModalOpen,
    setPublishModalOpen,
    editBookModalOpen,
    setEditBookModalOpen,
    pageRefs,
    pageContainerRefs,
    scrollContainerRef,
    activePageId,
    setActivePageId,
    isSavingChapter,
    setIsSavingChapter,
    isChatMinimized,
    setIsChatMinimized,
    standardPageHeightPx,
    setStandardPageHeightPx,
    scrollContainerWidthPx,
    setScrollContainerWidthPx
  } = useBookDetailState();
  const { toast } = useToast();
  const pageNameEditing = usePageNameEditing({
    bookId, chapters, setChapters, setPages, canEdit, readOnlyRoute: isForcedReadRoute,
  });
  const cancelPageNameEdit = pageNameEditing.cancel;
  const manualPageNavRef = useRef({ targetId: null, expiresAt: 0 });
  const navigationRequestRef = useRef(0);
  const navigationSaveRef = useRef(null);

  // ---------------------------------------------------------------------------
  // 📜 Continuous Scroll & Footer Logic
  // ---------------------------------------------------------------------------

  // ---------------------------------------------------------------------------
  // 🕐 User Input Tracking for Typing Cooldown
  // ---------------------------------------------------------------------------

  const lastUserInputAtRef = useRef({});
  const handleUserInput = useCallback((pageId) => {
    lastUserInputAtRef.current[pageId] = Date.now();
  }, []);
  const getLastUserInputAt = useCallback((pageId) => {
    return lastUserInputAtRef.current[pageId] || 0;
  }, []);

  // ---------------------------------------------------------------------------
  // 📄 Page API (cursor-aware for reflow)
  // ---------------------------------------------------------------------------
  const pageApi = useMemo(() => ({
    getBlocks: (pageId) => pageRefs.current?.[pageId]?.getBlocks?.() || [],
    setBlocks: (pageId, blocks, options) => {
      const api = pageRefs.current?.[pageId];
      if (!api?.setBlocks) return Promise.resolve();
      return api.setBlocks(blocks, options);
    },
    getScrollHeight: (pageId) => pageRefs.current?.[pageId]?.getContentScrollHeight?.() || 0,
    getClientHeight: (pageId) => pageRefs.current?.[pageId]?.getContentClientHeight?.() || 0,
    // Cursor APIs
    getSelection: (pageId) => pageRefs.current?.[pageId]?.getSelection?.() || null,
    getActiveBlockId: (pageId) => pageRefs.current?.[pageId]?.getActiveBlockId?.() || null,
    isCursorInLastBlock: (pageId) => pageRefs.current?.[pageId]?.isCursorInLastBlock?.() || false,
    isCursorAtEndOfPage: (pageId) => pageRefs.current?.[pageId]?.isCursorAtEndOfPage?.() || false,
    focusBlock: (pageId, blockId, pos) => pageRefs.current?.[pageId]?.focusBlock?.(blockId, pos) || false,
    focusAtStart: (pageId) => pageRefs.current?.[pageId]?.focusAtStart?.() || false,
    focusAtEnd: (pageId) => pageRefs.current?.[pageId]?.focusAtEnd?.() || false,
    splitActiveBlockAtCursor: (pageId) => pageRefs.current?.[pageId]?.splitActiveBlockAtCursor?.() || null,
  }), []);

  const { requestReflow } = usePaginationReflow({
    enabled: canEdit && !isForcedReadRoute && ['a4', 'scrapbook'].includes(book?.layoutMode),
    layoutMode: book?.layoutMode || 'standard',
    pages,
    setPages,
    pageDrafts,
    setPageDrafts,
    chapterId: selectedChapterId,
    getNewOrderBetween,
    pageApi,
    activePageId,
    getLastUserInputAt,
    canRemoveTempPages: true,
    allowAutoPageInsert: false,
    options: {
      maxMovesPerFrame: 1,
      maxOverflowMoves: 1,
      underfillPull: true,
      fillTargetRatio: 0.9,
      minFillRatio: 0.7,
      overflowStartPx: 0,
      overflowStopPx: 24,
      typingCooldownMs: 500,
    },
  });

  const reflowDebounceRef = useRef(null);
  const requestReflowDebounced = useCallback((pageId) => {
    if (!pageId) return;
    if (reflowDebounceRef.current) clearTimeout(reflowDebounceRef.current);
    reflowDebounceRef.current = setTimeout(() => {
      requestReflow(pageId);
    }, 200);
  }, [requestReflow]);

  // ---------------------------------------------------------------------------
  // 🚀 Fast-Path: Handle typing at end of full page
  // ---------------------------------------------------------------------------
  const focusMode = useFocusMode(!isForcedReadRoute && canEdit && viewMode === 'pages' && pages.length > 0);
  const pageAlign = focusMode.active || (!sidebar.open && isChatMinimized) ? 'center' : 'start';

  useEffect(() => {
    setViewMode(isForcedReadRoute ? 'pages' : 'chapter');
  }, [isForcedReadRoute]);

  const scrollToPage = useCallback((pageId, behavior = 'smooth') => {
    const container = scrollContainerRef.current;
    const target = pageContainerRefs.current[pageId];
    if (!container || !target) return false;
    const top = container.scrollTop + target.getBoundingClientRect().top - container.getBoundingClientRect().top;
    manualPageNavRef.current = { targetId: pageId, expiresAt: Date.now() + 1000 };
    container.scrollTo({ top, left: 0, behavior });
    setActivePageId(pageId);
    return true;
  }, [scrollContainerRef]);

  const handleBackspaceAtStart = useCallback((pageId) => {
    const pageIdx = pages.findIndex(p => p.id === pageId);
    if (pageIdx <= 0) return false;

    const page = pages[pageIdx];
    const blocks = pageRefs.current?.[pageId]?.getBlocks?.() || pageDrafts[pageId]?.blocks || [];
    if (!isBlocksEmpty(blocks)) return false;

    const prevPage = pages[pageIdx - 1];
    if (page?.id?.startsWith('temp_')) {
      setPages(prev => prev.filter(p => p.id !== pageId));
      setPageDrafts(prev => {
        const next = { ...prev };
        delete next[pageId];
        return next;
      });
      setChapters(prev => prev.map(c => c.id === selectedChapterId ? {
        ...c,
        pagesSummary: (c.pagesSummary || []).filter(ps => ps.pageId !== pageId)
      } : c));

      if (selectedPageId === pageId && prevPage) {
        setSelectedPageId(prevPage.id);
      }
    }

    setTimeout(() => {
      if (prevPage) {
        const container = scrollContainerRef.current;
        const target = pageContainerRefs.current[prevPage.id];
        if (container && target) {
          scrollToPage(prevPage.id);
        }
        focusWithRetry(pageRefs, prevPage.id, 'end');
      }
    }, 0);

    return true;
  }, [pages, pageDrafts, selectedChapterId, selectedPageId, scrollContainerRef, scrollToPage]);

  const removeTempPage = useCallback((pageId) => {
    const pageIdx = pages.findIndex(p => p.id === pageId);
    if (pageIdx < 0) return;
    const prevPage = pages[pageIdx - 1] || pages[pageIdx + 1] || null;

    setPages(prev => prev.filter(p => p.id !== pageId));
    setPageDrafts(prev => {
      const next = { ...prev };
      delete next[pageId];
      return next;
    });
    setChapters(prev => prev.map(c => c.id === selectedChapterId ? {
      ...c,
      pagesSummary: (c.pagesSummary || []).filter(ps => ps.pageId !== pageId)
    } : c));

    if (selectedPageId === pageId && prevPage) {
      setSelectedPageId(prevPage.id);
    }
  }, [pages, selectedChapterId, selectedPageId]);

  // A reading anchor works for entries of any length; intersection ratios do not.
  useEffect(() => {
    if (viewMode !== 'pages') return undefined;
    const container = scrollContainerRef.current;
    if (!container) return undefined;
    let frame = null;
    const updateActivePage = () => {
      frame = null;
      const viewport = container.getBoundingClientRect();
      const anchor = viewport.top + Math.min(160, viewport.height * 0.3);
      const entries = pages.map((page) => {
        const element = pageContainerRefs.current[page.id];
        return element ? { pageId: page.id, rect: element.getBoundingClientRect() } : null;
      }).filter(Boolean);
      const nav = manualPageNavRef.current;
      if (nav.targetId && Date.now() < nav.expiresAt) {
        const target = entries.find((entry) => entry.pageId === nav.targetId);
        if (target) {
          setActivePageId(target.pageId);
          if (Math.abs(target.rect.top - viewport.top) <= 2) {
            manualPageNavRef.current = { targetId: null, expiresAt: 0 };
          }
          return;
        }
      }
      const visible = entries.filter(({ rect }) => rect.bottom > viewport.top && rect.top < viewport.bottom);
      const atAnchor = visible.find(({ rect }) => rect.top <= anchor && rect.bottom > anchor);
      const nearest = atAnchor || visible.sort((a, b) => Math.abs(a.rect.top - anchor) - Math.abs(b.rect.top - anchor))[0];
      if (nearest) setActivePageId((current) => current === nearest.pageId ? current : nearest.pageId);
    };
    const schedule = () => {
      if (frame === null) frame = requestAnimationFrame(updateActivePage);
    };
    const observer = new ResizeObserver(schedule);
    observer.observe(container);
    pages.forEach((page) => {
      const element = pageContainerRefs.current[page.id];
      if (element) observer.observe(element);
    });
    container.addEventListener('scroll', schedule, { passive: true });
    schedule();
    return () => {
      observer.disconnect();
      container.removeEventListener('scroll', schedule);
      if (frame !== null) cancelAnimationFrame(frame);
    };
  }, [pages, viewMode, scrollContainerRef]);

  // Standard layout: compute viewport-based fixed page height
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;

    const compute = () => {
      const h = el.clientHeight || 0;
      const w = el.clientWidth || 0;
      // Keep standard pages page-like without pushing the action bar too far below the fold.
      const clampedHeight = Math.max(560, Math.min(760, h - 220));
      setStandardPageHeightPx(clampedHeight);
      setScrollContainerWidthPx(w);
    };

    compute();
    const ro = new ResizeObserver(() => compute());
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!pages?.length) return;
    const startId = activePageId || pages[0]?.id;
    if (startId) requestReflowDebounced(startId);
  }, [standardPageHeightPx, scrollContainerWidthPx, pages, activePageId, requestReflowDebounced]);

  useEffect(() => {
    if (!pages?.length) return;
    const firstId = pages[0]?.id;
    if (firstId) requestReflowDebounced(firstId);
  }, [pages?.length, requestReflowDebounced]);

  // Sync activePageId with selectedPageId when user clicks sidebar
  useEffect(() => {
    if (viewMode === 'pages' && selectedPageId) scrollToPage(selectedPageId, 'auto');
  }, [selectedPageId, viewMode, scrollToPage]);

  useEffect(() => {
    cancelPageNameEdit();
  }, [selectedChapterId]);

  const handleSaveChapter = async () => {
    if (!selectedChapterId || isSavingChapter) return;
    setIsSavingChapter(true);
    try {
      for (const page of pages) {
        await pageRefs.current?.[page.id]?.save?.();
      }
      toast({ title: 'Chapter saved', description: 'All pages have been saved.' });
    } catch (error) {
      console.error('Save chapter failed:', error);
      toast({ title: 'Save Failed', description: error.message || 'Could not save chapter.', variant: 'destructive' });
    } finally {
      setIsSavingChapter(false);
    }
  };

  const isFetchingRef = useRef(false);
  const loadedChaptersRef = useRef(new Set());

  // ---------------------------------------------------------------------------
  // ⚡ OPTIMIZATION 2: Smart Fetching Logic
  // ---------------------------------------------------------------------------
  useEffect(() => {
    // If we already have the book (from prefetch), DO NOT fetch from Firestore.
    if (book && chapters.length > 0 && location.state?.skipFetch) {
      console.log('⚡ Using prefetched data. Skipping network request.');

      // Clear the location state so a refresh DOES fetch fresh data
      // We use replaceState to modify history without navigating
      window.history.replaceState({}, document.title);
      return;
    }

    // If we are here, it means we entered via URL directly (no prefetch), so we fetch.
    if (isFetchingRef.current) return; // Prevent duplicate fetches

    const fetchBookData = async () => {
      if (!bookId) return;
      isFetchingRef.current = true;
      setLoading(true);
      console.log('🔄 Fetching book data from Firestore for:', bookId);

      try {
        // Fetch book and chapters in parallel
        const [bookSnap, chaptersSnap] = await Promise.all([
          getDoc(doc(firestore, 'books', bookId)),
          getDocs(query(collection(firestore, 'books', bookId, 'chapters'), orderBy('order')))
        ]);

        if (bookSnap.exists()) {
          setBook({ id: bookSnap.id, ...bookSnap.data() });
        } else {
          console.error('❌ Book not found');
          toast({ title: 'Error', description: 'Book not found', variant: 'destructive' });
        }

        const chaptersList = chaptersSnap.docs.map(d => ({ id: d.id, ...d.data() }));
        setChapters(chaptersList);

        // Logic to auto-select first chapter if none selected
        if (chaptersList.length > 0 && !selectedChapterId) {
          const firstId = chaptersList[0].id;
          setSelectedChapterId(firstId);
          setExpandedChapters(new Set([firstId]));
        }
      } catch (err) {
        console.error('Error fetching book:', err);
        toast({ title: 'Error', description: 'Failed to load book', variant: 'destructive' });
      } finally {
        setLoading(false);
        isFetchingRef.current = false;
      }
    };

    fetchBookData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookId]); // Remove dependencies that cause re-runs

  // ---------------------------------------------------------------------------
  // ⚡ OPTIMIZATION 3: Lazy Load Pages (On Chapter Selection)
  // ---------------------------------------------------------------------------

  const fetchPages = useCallback(async (chapterId) => {
    if (!chapterId || !bookId) return;
    console.log(`📄 Lazy loading pages for chapter: ${chapterId}`);

    try {
      const pagesRef = collection(firestore, 'books', bookId, 'chapters', chapterId, 'pages');
      const qy = query(pagesRef, orderBy('order'));
      const pagesSnap = await getDocs(qy);
      if (selectedChapterIdRef.current !== chapterId) return [];
      const persistedPages = pagesSnap.docs.map(doc => ({ id: doc.id, ...doc.data(), chapterId }));
      const pagesList = mergePersistedAndTempPagesNow(persistedPages, pagesStateRef.current, chapterId);
      setPages(pagesList);

      // Auto-select first page if none selected
      if (pagesList.length > 0) {
        setSelectedPageId(p => pagesList.some(pg => pg.id === p) ? p : pagesList[0].id);
      } else {
        setSelectedPageId(null);
      }

      // Mark as loaded
      loadedChaptersRef.current.add(chapterId);
      return pagesList;
    } catch (error) {
      console.error('Error fetching pages:', error);
      return [];
    }
  }, [bookId]);

  // Trigger page fetch when chapter selection changes
  useEffect(() => {
    if (selectedChapterId) {
      fetchPages(selectedChapterId);
    }
  }, [selectedChapterId, fetchPages]);

  useEffect(() => {
    if (!focusedChapterIdFromQuery || chapters.length === 0) return;
    const chapterExists = chapters.some((chapter) => chapter.id === focusedChapterIdFromQuery);
    if (!chapterExists) return;
    // Page snapshots refresh chapters; they must not replay an already handled deep link.
    const queryKey = `${bookId}:${isForcedReadRoute}:${focusedChapterIdFromQuery}:${focusedPageIdFromQuery || ''}`;
    if (lastAppliedChapterQueryRef.current === queryKey) return;
    lastAppliedChapterQueryRef.current = queryKey;

    setExpandedChapters((prev) => {
      const next = new Set(prev);
      next.add(focusedChapterIdFromQuery);
      return next;
    });
    if (selectedChapterIdRef.current !== focusedChapterIdFromQuery) {
      setPages([]);
      setActivePageId(null);
    }
    setSelectedChapterId(focusedChapterIdFromQuery);
    if (!isForcedReadRoute && !focusedPageIdFromQuery) {
      setViewMode('chapter');
    }
  }, [bookId, focusedChapterIdFromQuery, focusedPageIdFromQuery, chapters, isForcedReadRoute]);

  useEffect(() => {
    if (!focusedPageIdFromQuery) return;
    const pageExists = pages.some((page) => page.id === focusedPageIdFromQuery);
    if (!pageExists) return;
    setSelectedPageId(focusedPageIdFromQuery);
    if (!isForcedReadRoute) {
      setViewMode('pages');
    }
  }, [focusedPageIdFromQuery, pages, isForcedReadRoute]);

  // Real-time listener for pages (automatically updates when new pages are created)
  useEffect(() => {
    if (!selectedChapterId || !bookId) return;

    console.log('🔔 Setting up real-time listener for pages in chapter:', selectedChapterId);

    const pagesRef = collection(firestore, 'books', bookId, 'chapters', selectedChapterId, 'pages');
    const qy = query(pagesRef, orderBy('order'));

    const unsubscribe = onSnapshot(qy, (snapshot) => {
      console.log('📄 Pages snapshot update received:', snapshot.docs.length, 'pages');
      if (selectedChapterIdRef.current !== selectedChapterId) return;
      const persistedPages = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data(), chapterId: selectedChapterId }));

      setPages((prevPages) => {
        const pagesList = mergePersistedAndTempPagesNow(persistedPages, prevPages, selectedChapterId);

        setChapters((prevChapters) => prevChapters.map((chapter) => {
          if (chapter.id !== selectedChapterId) return chapter;
          return {
            ...chapter,
            pagesSummary: pagesList
              .map((p) => ({
                pageId: p.id,
                pageName: p.pageName || '',
                shortNote: p.shortNote || stripHtml(p.note || '').substring(0, 40) || 'Untitled Page',
                order: p.order
              }))
              .sort((a, b) => {
                const left = a.order == null ? '' : String(a.order);
                const right = b.order == null ? '' : String(b.order);
                return left.localeCompare(right, undefined, { numeric: true, sensitivity: 'base' });
              })
          };
        }));

        if (pagesList.length > 0) {
          setSelectedPageId((p) => pagesList.some((pg) => pg.id === p) ? p : pagesList[0].id);
        } else {
          setSelectedPageId(null);
        }

        return pagesList;
      });
    }, (error) => {
      console.error('❌ Error in pages snapshot listener:', error);
    });

    // Cleanup listener on unmount or chapter change
    return () => {
      console.log('🔕 Cleaning up pages listener for chapter:', selectedChapterId);
      unsubscribe();
    };
  }, [selectedChapterId, bookId]);

  // Keep the selected chapter summary in sync with server generated summaries.
  useEffect(() => {
    if (!selectedChapterId || !bookId) return;

    const chapterRef = doc(firestore, 'books', bookId, 'chapters', selectedChapterId);
    const unsubscribe = onSnapshot(chapterRef, (snapshot) => {
      if (!snapshot.exists() || selectedChapterIdRef.current !== selectedChapterId) return;
      const chapterSummary = snapshot.data()?.chapterSummary || '';
      setChapters((previousChapters) => previousChapters.map((chapter) => (
        chapter.id === selectedChapterId ? { ...chapter, chapterSummary } : chapter
      )));
    }, (error) => {
      console.error('Chapter summary listener failed:', error);
    });

    return unsubscribe;
  }, [bookId, selectedChapterId]);

  // Deprecated old fetchers (keeping names to avoid breaking other refs if any, but making them no-ops or aliased)
  // We don't need separate fetchChapters anymore as it's handled in main effect
  const fetchChapters = useCallback(async () => {
    if (!bookId) return;
    const chaptersRef = collection(firestore, 'books', bookId, 'chapters');
    const qy = query(chaptersRef, orderBy('order'));
    const chaptersSnap = await getDocs(qy);
    const chaptersList = chaptersSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    setChapters(chaptersList);
  }, [bookId]);

  const handleDraftChange = useCallback((pageId, newContent) => {
    setPageDrafts(prev => {
      if (newContent === null) {
        const next = { ...prev };
        delete next[pageId];
        return next;
      }
      return { ...prev, [pageId]: newContent };
    });
  }, []);

  // Permission checks
  const memberPermissions = book?.memberPermissions?.[user?.uid] || {};
  const collaborationPermissions = isOwner
    ? {
      canManageMedia: true,
      canInviteCoAuthors: true,
      canManagePendingInvites: true,
      canRemoveCoAuthors: true,
    }
    : {
      canManageMedia: !!memberPermissions.canManageMedia,
      canInviteCoAuthors: !!memberPermissions.canInviteCoAuthors,
      canManagePendingInvites: !!memberPermissions.canManagePendingInvites,
      canRemoveCoAuthors: !!memberPermissions.canRemoveCoAuthors,
    };
  const canOpenCoAuthorModal = isOwner
    || collaborationPermissions.canInviteCoAuthors
    || collaborationPermissions.canManagePendingInvites
    || collaborationPermissions.canRemoveCoAuthors;
  const getSidebarPagesForChapter = useCallback((chapterId, chapterCollection = chapters, pageCollection = pages, selectedId = selectedChapterId) => {
    const chapter = chapterCollection.find((c) => c.id === chapterId);
    const chapterSummary = chapter?.pagesSummary || [];

    // For the selected chapter, trust the live pages state but reuse summary text fallback.
    if (chapterId === selectedId) {
      const fallbackTitleById = new Map(chapterSummary.map((item) => [item.pageId, item.shortNote]));
      const fallbackNameById = new Map(chapterSummary.map((item) => [item.pageId, item.pageName || '']));
      return [...pageCollection]
        .map((p) => {
          const draftTitle = (pageDrafts?.[p.id]?.templateContent?.title || '').trim();
          const savedTemplateTitle = (p?.content?.title || '').trim();
          const syncedTemplateTitle = draftTitle || savedTemplateTitle;
          const isBabyTemplatePage = p?.type === 'babyJournalPage';
          const fallbackName = p.pageName ?? fallbackNameById.get(p.id) ?? '';
          const fallbackShort = p.shortNote || fallbackTitleById.get(p.id) || stripHtml(p.note || '').substring(0, 40) || 'Untitled Page';

          const pageName = isBabyTemplatePage && syncedTemplateTitle ? syncedTemplateTitle : fallbackName;
          const shortNote = isBabyTemplatePage && syncedTemplateTitle ? syncedTemplateTitle : fallbackShort;

          return {
            pageId: p.id,
            pageName,
            shortNote,
            order: p.order
          };
        })
        .sort((x, y) => compareOrder(x.order, y.order));
    }

    return [...chapterSummary].sort((x, y) => compareOrder(x.order, y.order));
  }, [chapters, pages, pageDrafts, selectedChapterId]);
  const orderedChapters = useMemo(
    () => [...chapters].sort((a, b) => compareOrder(a.order, b.order)),
    [chapters]
  );
  const currentChapterIndex = useMemo(
    () => orderedChapters.findIndex((c) => c.id === selectedChapterId),
    [orderedChapters, selectedChapterId]
  );
  const nextChapter = useMemo(
    () => (currentChapterIndex >= 0 ? orderedChapters[currentChapterIndex + 1] || null : null),
    [orderedChapters, currentChapterIndex]
  );
  const nextChapterLabel = nextChapter ? `Continue to ${nextChapter.title}` : '';
  const selectedChapter = chapters.find((chapter) => chapter.id === selectedChapterId);
  const chapterTitle = selectedChapter?.title;
  const chapterSummary = typeof selectedChapter?.chapterSummary === 'string'
    ? selectedChapter.chapterSummary.trim()
    : '';
  const getAssistantPageContext = (contextChapterId, contextPageId) => {
    if (contextChapterId !== selectedChapterId) return null;
    const page = pages.find((item) => item.id === contextPageId);
    if (!page) return null;
    const draft = pageDrafts[contextPageId];
    const blocks = pageRefs.current[contextPageId]?.getBlocks?.() || draft?.blocks;
    const template = draft?.templateContent || page.content;
    const templateText = template && typeof template === 'object'
      ? Object.values(template).filter((value) => typeof value === 'string' && !/^https?:\/\//.test(value)).join('\n')
      : '';
    const text = Array.isArray(blocks) && blocks.length
      ? getPageWritingText({ blocks })
      : templateText || getPageWritingText({ html: draft?.html || page.note || '' });
    return { title: draft?.pageName ?? page.pageName, text, isDraft: Boolean(draft) || contextPageId.startsWith('temp_') };
  };
  // Permissions end

  const publishedKinds = book?.published || {};
  const isPublished = Boolean(publishedKinds.book || publishedKinds.movie);

  const openPublishDialog = async () => {
    try {
      // The published copy is made from saved pages.
      if (hasPageDrafts) await savePageDrafts();
      setPublishModalOpen(true);
    } catch (_) {
      // savePageDrafts already told the user what failed.
    }
  };

  const refreshPublished = async () => {
    try {
      const snapshot = await getDoc(doc(firestore, 'books', bookId));
      setBook((current) => (current ? { ...current, published: snapshot.data()?.published || null } : current));
    } catch (error) {
      console.warn('Could not refresh the published state:', error);
    }
  };

  const refreshBookData = useCallback(async () => {
    if (!bookId) return;
    const bookRef = doc(firestore, 'books', bookId);
    const bookSnap = await getDoc(bookRef);
    if (bookSnap.exists()) {
      setBook({ id: bookSnap.id, ...bookSnap.data() });
    }
  }, [bookId]);

  const coAuthors = useCoAuthors({
    bookId, book, setBook, isOwner, collaborationPermissions, canOpenCoAuthorModal, refreshBookData,
  });

  const handleBookUpdate = (updatedBook) => {
    setBook(prev => ({ ...prev, ...updatedBook }));
  };

  const { modalState, openDeleteModal, closeModal, handleConfirmDelete } = useDeleteFromBook({
    bookId, chapters, setChapters, pages, setPages, pageDrafts, setPageDrafts, selectedPageId, setSelectedPageId,
    isOwner, readOnlyRoute: isForcedReadRoute, removeTempPage, fetchChapters,
  });

  const { onDragEnd } = usePageDrag({
    bookId, chapters, setChapters, pages, setPages, selectedChapterId, readOnlyRoute: isForcedReadRoute,
    getSidebarPagesForChapter, fetchPages,
  });

  const newChapter = useCreateChapter({
    bookId, chapters, setChapters, setPages, setExpandedChapters, setSelectedChapterId, navigateToChapter,
    canEdit, readOnlyRoute: isForcedReadRoute,
  });

  // Legacy AI functions removed. PageEditor handles AI writes internally.
  // Keeping this comment as placeholder if logic path is needed.

  const handlePageFocus = useCallback((pageId) => {
    // console.log('Focus triggered for:', pageId);
    if (pageId && activePageId !== pageId) {
      console.log('Set active page (focus):', pageId);
      setActivePageId(pageId);
    }
  }, [activePageId]);

  const handlePageNavigate = useCallback(async (pageId, direction) => {
    const currentIndex = pages.findIndex(p => p.id === pageId);
    if (currentIndex === -1) return;

    let targetPageId = null;
    if (direction === 'next' && currentIndex < pages.length - 1) {
      targetPageId = pages[currentIndex + 1].id;
    } else if (direction === 'prev' && currentIndex > 0) {
      targetPageId = pages[currentIndex - 1].id;
    }

    if (targetPageId) {
      scrollToPage(targetPageId, 'smooth');
      // Focus using PageEditor ref with proper cursor positioning
      const focusPosition = direction === 'next' ? 'start' : 'end';
      console.log(`📄 handlePageNavigate: Moving cursor to ${direction} page ${targetPageId} at ${focusPosition}`);
      await focusWithRetry(pageRefs, targetPageId, focusPosition);
    }
  }, [pages, scrollToPage]);

  const { isAddingPage, handleAddPage } = useAddPage({
    bookId, book, pages, setPages, setChapters, setPageDrafts, selectedChapterId, setSelectedPageId, setViewMode,
    canEdit, readOnlyRoute: isForcedReadRoute, pageRefs, scrollToPage,
  });

  const hasPageDrafts = pages.some((page) => pageDrafts[page.id] != null);
  const clips = usePageClips({
    bookId, book, pages, pageRefs, viewMode, selectedChapterId, selectedPageId, activePageId,
    readOnlyRoute: isForcedReadRoute, isOwner, collaborationPermissions,
  });

  // Scrolling can focus a different page from the URL selection. Save every
  // dirty entry before a navigation can unmount its editor.
  const savePageDrafts = useCallback(async () => {
    if (navigationSaveRef.current) return navigationSaveRef.current;
    const dirtyPages = pages.filter((page) => pageDrafts[page.id] != null);
    const saving = (async () => {
      for (const page of dirtyPages) {
        const editor = pageRefs.current[page.id];
        if (!editor?.save || await editor.save({ silent: true }) === false) {
          throw new Error('Could not save page changes.');
        }
      }
    })();
    navigationSaveRef.current = saving;
    try {
      await saving;
    } catch (error) {
      toast({ title: 'Changes could not be saved', description: 'Please try saving again before leaving this page.', variant: 'destructive' });
      throw error;
    } finally {
      navigationSaveRef.current = null;
    }
  }, [pages, pageDrafts, toast]);

  const navigateAfterSaving = useCallback(async (url) => {
    try {
      if (hasPageDrafts) await savePageDrafts();
      navigate(url);
    } catch (_) {
      // Keep the editor open when persistence fails.
    }
  }, [hasPageDrafts, savePageDrafts, navigate]);

  const requestSelectPage = useCallback(async (chapterId, pageId) => {
    if (chapterId === selectedChapterId && pageId === selectedPageId && pageId === activePageId) {
      scrollToPage(pageId, 'auto');
      return;
    }
    const navigationRequest = ++navigationRequestRef.current;
    if (hasPageDrafts) {
      try {
        await savePageDrafts();
      } catch (_) {
        return;
      }
    }
    if (navigationRequest !== navigationRequestRef.current) return;
    if (chapterId !== selectedChapterId) {
      setPages([]);
      setActivePageId(null);
    }
    setViewMode('pages');
    manualPageNavRef.current = { targetId: pageId, expiresAt: Date.now() + 800 };
    const query = new URLSearchParams(location.search);
    query.set('chapter', chapterId);
    query.set('page', pageId);
    navigate(`${location.pathname}?${query.toString()}`, { replace: true });
    setSelectedChapterId(chapterId);
    setSelectedPageId(pageId);
    if (chapterId === selectedChapterId) scrollToPage(pageId, 'auto');
  }, [scrollToPage, hasPageDrafts, savePageDrafts, selectedChapterId, selectedPageId, activePageId, location.pathname, location.search, navigate]);

  const requestSelectChapter = useCallback(async (chapterId) => {
    const navigationRequest = ++navigationRequestRef.current;
    try {
      if (hasPageDrafts) await savePageDrafts();
    } catch (_) { return; }
    if (navigationRequest !== navigationRequestRef.current) return;
    if (chapterId !== selectedChapterId) setPages([]);
    setActivePageId(null);
    setSelectedPageId(null);
    setSelectedChapterId(chapterId);
    navigateToChapter(chapterId);
    setViewMode(isForcedReadRoute ? 'pages' : 'chapter');
    setExpandedChapters(new Set([chapterId]));
  }, [hasPageDrafts, savePageDrafts, selectedChapterId, navigateToChapter, isForcedReadRoute]);

  const requestAddPage = useCallback(async () => {
    if (hasPageDrafts) {
      try { await savePageDrafts(); } catch (_) { return; }
    }
    await handleAddPage(false);
  }, [hasPageDrafts, savePageDrafts, handleAddPage]);

  const requestAddPageAfter = useCallback(async (pageId) => {
    if (!pageId) return;
    if (hasPageDrafts) {
      try { await savePageDrafts(); } catch (_) { return; }
    }
    await handleAddPage(false, '', pageId);
  }, [hasPageDrafts, savePageDrafts, handleAddPage]);

  // A chapter's pages have to be loaded before a page can go after its last one, so the page is added on the next render.
  const [addPageToChapterId, setAddPageToChapterId] = useState(null);
  const requestAddPageToChapter = async (chapterId) => {
    setExpandedChapters((prev) => new Set(prev).add(chapterId));
    if (chapterId === selectedChapterId) {
      await requestAddPage();
      return;
    }
    loadedChaptersRef.current.delete(chapterId);
    await requestSelectChapter(chapterId);
    await fetchPages(chapterId);
    if (selectedChapterIdRef.current !== chapterId) return;
    if (loadedChaptersRef.current.has(chapterId)) setAddPageToChapterId(chapterId);
    else toast({ title: 'Could not add the page', description: 'The pages of this chapter did not load. Please try again.', variant: 'destructive' });
  };
  useEffect(() => {
    if (!addPageToChapterId) return;
    setAddPageToChapterId(null);
    if (addPageToChapterId === selectedChapterId) handleAddPage(false);
  }, [addPageToChapterId, selectedChapterId, handleAddPage]);

  const handleGoToNextChapter = useCallback(async () => {
    if (!nextChapter || isChapterSwitching) return;

    if (hasPageDrafts) {
      try {
        await savePageDrafts();
      } catch (_) {
        return;
      }
    }

    setIsChapterSwitching(true);
    try {
      setExpandedChapters(new Set([nextChapter.id]));
      setViewMode('pages');
      setPages([]);
      setActivePageId(null);
      setSelectedChapterId(nextChapter.id);
      navigateToChapter(nextChapter.id);
      setSelectedPageId(null);

      const container = scrollContainerRef.current;
      if (container) {
        container.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
      }

      const nextPages = await fetchPages(nextChapter.id);
      if (nextPages?.length > 0) {
        const firstPageId = nextPages[0].id;
        const query = new URLSearchParams(location.search);
        query.set('chapter', nextChapter.id);
        query.set('page', firstPageId);
        navigate(`${location.pathname}?${query.toString()}`, { replace: true });
        setViewMode('pages');
        setSelectedPageId(firstPageId);
      }
    } finally {
      setIsChapterSwitching(false);
    }
  }, [
    nextChapter,
    isChapterSwitching,
    hasPageDrafts,
    savePageDrafts,
    fetchPages,
    navigateToChapter,
    navigate,
    location.pathname,
    location.search
  ]);

  function handlePageUpdate(update, targetPageId = update?.id) {
    setPages(prevPages => {
      const current = prevPages.find(p => p.id === targetPageId);
      if (!current) return prevPages;

      const updatedPage = (typeof update === 'function') ? update(current) : update;

      // Update pages array
      const nextPages = prevPages.map(p => p.id === updatedPage.id ? updatedPage : p);

      // If shortNote provided, reflect it in the chapter sidebar (Optimistic Update)
      // The backend (updatePage) handles the actual Firestore update for pagesSummary
      if (updatedPage.shortNote || updatedPage.pageName !== undefined) {
        setChapters(prevChapters => prevChapters.map(c => {
          if (c.id !== selectedChapterId) return c;

          const updatedPagesSummary = (c.pagesSummary || []).map(ps =>
            ps.pageId === updatedPage.id
              ? {
                ...ps,
                ...(updatedPage.shortNote ? { shortNote: updatedPage.shortNote } : {}),
                ...(updatedPage.pageName !== undefined ? { pageName: updatedPage.pageName } : {})
              }
              : ps
          );

          return { ...c, pagesSummary: updatedPagesSummary };
        }));
      }

      return nextPages;
    });
  }

  const handleReplacePageId = (oldId, newPage, { savedDraftVersion } = {}) => {
    setPages((prev) => {
      const replaced = prev.map((p) => (p.id === oldId ? newPage : p));
      const withInsertedPersisted = replaced.some((p) => p.id === newPage.id)
        ? replaced
        : [...replaced, newPage];

      const withoutTempTwin = withInsertedPersisted.filter((p) => {
        if (!p?.id?.startsWith('temp_')) return true;
        if (p.id === oldId) return false;
        if (!newPage?.order) return true;
        return p.order !== newPage.order;
      });

      return withoutTempTwin.sort((a, b) => compareOrder(a.order, b.order));
    });

    const shortNote = stripHtml(newPage.note || '').substring(0, 40) || 'Untitled Page';
    setChapters((prev) => prev.map((chapterItem) => {
      if (chapterItem.id !== selectedChapterId) return chapterItem;
      const replacedSummary = (chapterItem.pagesSummary || [])
        .filter((ps) => ps.pageId !== oldId)
        .filter((ps) => ps.pageId !== newPage.id);
      return {
        ...chapterItem,
        pagesSummary: [...replacedSummary, {
          pageId: newPage.id,
          pageName: newPage.pageName || '',
          shortNote,
          order: newPage.order
        }].sort((a, b) => compareOrder(a.order, b.order))
      };
    }));

    setPageDrafts(prev => {
      const val = prev[oldId];
      const next = { ...prev };
      delete next[oldId];
      if (val !== undefined && val.updatedAt !== savedDraftVersion) next[newPage.id] = val;
      return next;
    });
    if (selectedPageId === oldId) setSelectedPageId(newPage.id);
    if (activePageId === oldId) setActivePageId(newPage.id);
  };

  // Only fixed paper layouts reflow; journal entries retain their own blocks.

  const chapterTitleEditing = useChapterTitleEditing({
    bookId, chapters, setChapters, canEdit, readOnlyRoute: isForcedReadRoute,
  });

  if (loading) {
    return <BookLoading />;
  }

  return (
    <>
      <ConfirmationModal {...modalState} onClose={closeModal} onConfirm={handleConfirmDelete} />
      <SaveTitleDialog
        open={chapterTitleEditing.saveConfirmOpen}
        onOpenChange={chapterTitleEditing.setSaveConfirmOpen}
        onDiscard={chapterTitleEditing.discardChanges}
        onSave={chapterTitleEditing.saveConfirmed}
      />

      <PublishDialog
        bookId={bookId}
        open={publishModalOpen}
        onOpenChange={setPublishModalOpen}
        onChanged={refreshPublished}
      />

      <EditBookModal
        isOpen={editBookModalOpen}
        onClose={() => setEditBookModalOpen(false)}
        book={book}
        onUpdate={handleBookUpdate}
      />

      <CoAuthorsDialog
        book={book}
        user={user}
        isOwner={isOwner}
        collaborationPermissions={collaborationPermissions}
        {...coAuthors}
      />

      <DragDropContext
        onDragStart={() => {
          isDraggingPageRef.current = true;
        }}
        onDragEnd={async (result) => {
          try {
            await onDragEnd(result);
          } finally {
            // Let click handlers settle before re-enabling row click behavior.
            requestAnimationFrame(() => {
              isDraggingPageRef.current = false;
            });
          }
        }}
      >
        <div className="flex flex-col h-full overflow-hidden">
          {/* Main Content */}
          <div className="relative flex flex-1 overflow-hidden">
            <ChapterSidebar
              book={book}
              chapters={chapters}
              canEdit={canEdit}
              isOwner={isOwner}
              readOnlyRoute={isForcedReadRoute}
              viewMode={viewMode}
              selectedChapterId={selectedChapterId}
              currentPageId={activePageId || selectedPageId}
              expandedChapters={expandedChapters}
              setExpandedChapters={setExpandedChapters}
              sidebar={sidebar}
              newChapter={newChapter}
              chapterTitle={chapterTitleEditing}
              pageName={pageNameEditing}
              isDraggingPageRef={isDraggingPageRef}
              isAddingPage={isAddingPage}
              getSidebarPagesForChapter={getSidebarPagesForChapter}
              requestSelectChapter={requestSelectChapter}
              requestSelectPage={requestSelectPage}
              requestAddPageAfter={requestAddPageAfter}
              requestAddPageToChapter={requestAddPageToChapter}
              setViewMode={setViewMode}
              openDeleteModal={openDeleteModal}
              onNavigate={navigateAfterSaving}
              onEditDetails={() => setEditBookModalOpen(true)}
            />

            <div className="flex min-w-0 flex-1 flex-col">
          {focusMode.active && <FocusModeBar title={chapterTitle || book?.babyName} focusMode={focusMode} />}
          <BookHeader
            focusMode={focusMode}
            book={book}
            bookId={bookId}
            chapterId={selectedChapterId}
            chapterTitle={selectedChapterId ? chapterTitle : ''}
            pageId={viewMode === 'pages' ? (activePageId || selectedPageId) : null}
            isOwner={isOwner}
            canEdit={canEdit}
            readOnlyRoute={isForcedReadRoute}
            isPublished={isPublished}
            canOpenCoAuthorModal={canOpenCoAuthorModal}
            canInviteCoAuthors={coAuthors.canInviteCoAuthors}
            slotLimit={coAuthors.slotLimit}
            slotsFull={coAuthors.slotsFull}
            actionsDisabled={coAuthors.actionsDisabled}
            sidebarOpen={sidebar.open}
            onOpenSidebar={() => sidebar.setOpen(true)}
            onNavigate={navigateAfterSaving}
            onEdit={() => navigate(`/book/${bookId}`)}
            onPublish={openPublishDialog}
            onOpenCoAuthors={() => coAuthors.onOpenChange(true)}
          />
            <div className="relative flex min-h-0 flex-1 overflow-hidden">
            {/* Center: Editor List */}
            <div className="flex-1 flex flex-col min-h-0 relative bg-background overflow-hidden">
              <div
                className="book-writing-scroll flex-1 h-full min-w-0 overflow-y-auto overflow-x-hidden"
                data-testid="book-pages-scroll"
                ref={scrollContainerRef}
              >
                <div className={viewMode === 'pages' ? 'book-writing-pages min-h-full flex flex-col items-stretch gap-8 px-0 pb-8' : 'min-h-full pb-32'}>
                  {selectedChapterId ? (
                    <>
                      {viewMode === 'chapter' ? (
                        <ChapterOverview
                          title={chapterTitle}
                          summary={chapterSummary}
                          pageCount={pages.length}
                          canEdit={canEdit}
                          isAddingPage={isAddingPage}
                          onViewPages={() => { setViewMode('pages'); setSelectedPageId(pages[0].id); }}
                          onAddPage={requestAddPage}
                          onExploreIdeas={() => openWritingAssistant('ideas')}
                        />
                      ) : (
                        /* Pages View: Show all pages */
                        pages.length > 0 ? (
                          <>
                            {pages.map((p, index) => (
                              <div
                                key={p.id}
                                ref={el => pageContainerRefs.current[p.id] = el}
                                data-page-id={p.id}
                                className="book-writing-page w-full min-w-0 px-0"
                              >
                                <PageEditor
                                  ref={el => pageRefs.current[p.id] = el}
                                  bookId={bookId}
                                  chapterId={p.chapterId || selectedChapterId}
                                  page={p}
                                  onPageUpdate={(update) => handlePageUpdate(update, p.id)}
                                  onAddPage={handleAddPage}
                                  onNavigate={(dir) => handlePageNavigate(p.id, dir)}
                                  pageIndex={index}
                                  totalPages={pages.length}
                                  chapterTitle={chapterTitle}
                                  previousPageName={pages[index - 1]?.pageName}
                                  nextPageName={pages[index + 1]?.pageName}
                                  draft={pageDrafts[p.id]}
                                  onDraftChange={(pageId, val) => handleDraftChange(pageId, val)}
                                  onBlocksChange={(pageId) => requestReflowDebounced(pageId)}
                                  onRequestReflow={(pageId) => requestReflow(pageId)}
                                  onBackspaceAtStart={handleBackspaceAtStart}
                                  onUserInput={handleUserInput}
                                  onFocus={handlePageFocus}
                                  onReplacePageId={handleReplacePageId}
                                  onRequestPageDelete={(page, pageIndex) => openDeleteModal('page', { ...page, chapterId: selectedChapterId, pageId: page.id, pageIndex })}
                                  onCreateVideo={clips.handleCreateVideo}
                                  clipPreviewUrl={clips.clipsByPage.get(`${p.chapterId || selectedChapterId}/${p.id}`)}
                                  clipStatus={clips.clipListStatus}
                                  clipJobStatus={clips.directClipStatusByPage.get(`${p.chapterId || selectedChapterId}/${p.id}`)}
                                  layoutMode={book?.layoutMode}
                                  pageAlign={pageAlign}
                                  standardPageHeightPx={standardPageHeightPx}
                                  lengthGuideTarget={lengthGuideTarget}
                                  onLengthGuideTargetChange={setLengthGuideTarget}
                                  readOnly={isForcedReadRoute || !canEdit}
                                  onStartEditing={isForcedReadRoute && canEdit ? () => navigate(`/book/${bookId}?chapter=${p.chapterId || selectedChapterId}&page=${p.id}`) : undefined}
                                  canUploadMedia={isOwner || collaborationPermissions.canManageMedia}
                                  canCreateVideo={clips.canCreateVideo}
                                  creatingVideoJob={clips.creatingVideoJob}
                                />
                              </div>
                            ))}
                          </>
                        ) : (
                          <div className="flex flex-col justify-center items-center text-center h-full p-6">
                            <p className="text-control text-muted-foreground">No pages in this chapter yet.</p>
                          </div>
                        )
                      )}
                    </>
                  ) : (
                    <div className="flex flex-col justify-center items-center text-center h-full p-6">
                      <h2 className="text-section text-foreground">Select a chapter</h2>
                      <p className="mt-1 max-w-xs text-control text-muted-foreground">Create a new chapter to get started.</p>
                    </div>
                  )}

              {viewMode === 'pages' && pages.length > 0 && nextChapter && (
                <div className="flex justify-center px-4 pb-8">
                  <Button
                    variant="outline"
                    onClick={handleGoToNextChapter}
                    disabled={isChapterSwitching}
                    className="continue-next-chapter-btn pointer-events-auto min-w-[220px]"
                  >
                    {isChapterSwitching ? (
                      <>
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                        Loading next chapter...
                      </>
                    ) : (
                      nextChapterLabel
                    )}
                  </Button>
                </div>
              )}

                  {/* Space at bottom for scrolling past last page */}
                  <div className="h-8 shrink-0" />
                </div>
              </div>
              {isChapterSwitching && (
                <div className="absolute inset-0 z-40 flex items-center justify-center bg-background/60 backdrop-blur-[2px]">
                  <div className="inline-flex items-center rounded-card border border-border bg-popover px-3.5 py-2 text-control text-foreground shadow-md">
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Loading chapter...
                  </div>
                </div>
              )}

              {/* Sticky Footer - Only show in pages mode */}
              {showGlobalPagesFooter && pages.length > 0 && viewMode === 'pages' && (
                <div className="shrink-0 border-t border-border bg-card/80 backdrop-blur-md p-4 z-30">
                  <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-4">
                    {/* Status Indicator */}
                    <div className="flex items-center gap-4 text-control text-muted-foreground">
                      <span className="font-medium text-foreground">
                        {activePageId
                          ? `Page ${pages.findIndex(p => p.id === activePageId) + 1} of ${pages.length}`
                          : 'No page selected'}
                      </span>
                      {activePageId && pageDrafts[activePageId] && (
                        <span className="flex items-center gap-1.5 text-tiny text-muted-foreground">
                          <div className="h-1.5 w-1.5 rounded-full bg-warning"></div>
                          Unsaved changes
                        </span>
                      )}
                    </div>

                    {/* Controls */}
                    <div className="flex items-center gap-2">
                      <Button
                        onClick={async () => {
                          if (activePageId && pageRefs.current[activePageId]?.save) {
                            await pageRefs.current[activePageId].save();
                          }
                        }}
                        variant="appPrimary"
                        size="sm"
                        disabled={!activePageId}
                        className="min-w-[100px]"
                      >
                        Save Page
                      </Button>
                      <Button
                        onClick={handleSaveChapter}
                        variant="appSuccess"
                        size="sm"
                        className="min-w-[130px]"
                        disabled={!selectedChapterId || isSavingChapter}
                      >
                        Save Chapter
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Right Sidebar: Chat */}
            {!isForcedReadRoute && (
              <ChatPanel
                key={bookId}
                autoOpenWidth={ASSISTANT_AUTO_OPEN_WIDTH[book?.layoutMode] || ASSISTANT_AUTO_OPEN_WIDTH.standard}
                onMinimizeChange={setIsChatMinimized}
                bookId={bookId}
                chapterId={selectedChapterId}
                bookTitle={book?.title || book?.babyName}
                chapters={orderedChapters}
                pages={pages}
                pageId={viewMode === 'pages' ? (activePageId || selectedPageId) : undefined}
                getPageContext={getAssistantPageContext}
                openRequest={assistantRequest}
                onPageCreated={() => { fetchPages(selectedChapterId); fetchChapters(); }}
              />
            )}
          </div>
            </div>
          </div>
        </div>
      </DragDropContext>
      <ManimVideoDialog
        open={clips.videoDialogOpen}
        onOpenChange={(open) => { if (!clips.creatingVideoJob) clips.setVideoDialogOpen(open); }}
        defaultInstruction={clips.videoDialogContext.instruction}
        bookId={bookId}
        chapterId={selectedChapterId}
        pageId={clips.videoDialogContext.pageId}
        loading={clips.creatingVideoJob}
        onConfirm={clips.handleConfirmVideoDialog}
      />
      <style>{`
        .baby-page-turn-enter {
          animation: babyPageTurnEnter 620ms cubic-bezier(0.2, 0.8, 0.2, 1);
          transform-origin: right center;
          perspective: 1400px;
        }

        @keyframes babyPageTurnEnter {
          0% {
            transform: rotateY(16deg) scale(0.985);
            opacity: 0.92;
            filter: saturate(0.95);
          }
          55% {
            transform: rotateY(-6deg) scale(1.002);
            opacity: 0.98;
          }
          100% {
            transform: rotateY(0deg) scale(1);
            opacity: 1;
            filter: saturate(1);
          }
        }
      `}</style>
    </>
  );
};

export default BookDetail;
