import { useEffect, useRef, useState } from 'react';
import {
  fetchConversationHistory,
  fetchConversationById,
  getConversationHistoryCache,
  upsertConversationHistory,
} from '@/services/conversationHistoryService';
import { HISTORY_PAGE_SIZE, normalizeHistoryConversationMessages } from '@/lib/dashboardChat';

/** Recent conversations: the panel, its pages, and opening or leaving a conversation. `chat` is useDashboardChat(). */
const useConversationHistory = (chat) => {
  const {
    conversationId, setConversationId, setActiveConversationMeta, setMessages, setPrompt, setResearchMode,
    isChatStarted, setIsChatStarted, historySelectionLoadingId, setHistorySelectionLoadingId, submissionPending,
  } = chat;
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [historyItems, setHistoryItems] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyLoadingMore, setHistoryLoadingMore] = useState(false);
  const [historyHasMore, setHistoryHasMore] = useState(true);
  const [historyNextPage, setHistoryNextPage] = useState(1);
  const [historyError, setHistoryError] = useState('');
  // The conversation that could not be opened. It is not the current one, so the next message starts a new one.
  const [failedConversation, setFailedConversation] = useState(null);
  const historyPanelRef = useRef(null);

  const syncHistoryFromCache = () => {
    const cached = getConversationHistoryCache({ scope: 'dashboard', size: HISTORY_PAGE_SIZE });
    if (!cached.cached) return false;
    setHistoryItems(cached.items);
    setHistoryHasMore(cached.hasMore);
    setHistoryNextPage(cached.nextPage);
    return cached.items.length > 0;
  };

  const loadHistoryPage = async (page = 1, { force = false } = {}) => {
    const safePage = Math.max(1, Number(page) || 1);
    if (safePage === 1) {
      setHistoryLoading(true);
    } else {
      setHistoryLoadingMore(true);
    }
    setHistoryError('');

    try {
      const result = await fetchConversationHistory({
        scope: 'dashboard',
        page: safePage,
        size: HISTORY_PAGE_SIZE,
        force,
      });
      setHistoryItems(result.items);
      setHistoryHasMore(result.hasMore);
      setHistoryNextPage(result.nextPage);
    } catch (error) {
      setHistoryError(error?.message || 'Failed to load conversation history.');
    } finally {
      if (safePage === 1) {
        setHistoryLoading(false);
      } else {
        setHistoryLoadingMore(false);
      }
    }
  };

  const toggleHistoryMenu = async () => {
    const next = !isHistoryOpen;
    setIsHistoryOpen(next);
    if (!next) return;

    const hasCachedItems = syncHistoryFromCache();
    if (!hasCachedItems) {
      await loadHistoryPage(1);
    }
  };

  const handleNewConversation = () => {
    if (submissionPending.current || historySelectionLoadingId) return;
    setFailedConversation(null);
    setConversationId('');
    setActiveConversationMeta(null);
    setMessages([]);
    setPrompt('');
    setResearchMode(false);
    setIsChatStarted(false);
    setIsHistoryOpen(false);
  };

  const handleSelectConversation = async (entry) => {
    const selectedId = String(entry?.conversationId || entry?.id || '').trim();
    if (!selectedId || submissionPending.current || historySelectionLoadingId) return;
    if (selectedId === conversationId && isChatStarted) {
      setIsHistoryOpen(false);
      return;
    }
    const fallbackMessages = normalizeHistoryConversationMessages(entry);
    setHistorySelectionLoadingId(selectedId);
    setFailedConversation(null);
    setHistoryError('');
    setConversationId(selectedId);
    setActiveConversationMeta(entry);
    setMessages([]);
    setIsChatStarted(false);
    setPrompt('');
    setResearchMode(false);
    setIsHistoryOpen(false);

    try {
      const result = await fetchConversationById({ conversationId: selectedId });
      const resolvedMessages = Array.isArray(result?.messages) ? result.messages : [];
      const nextMessages = resolvedMessages.length > 0 ? resolvedMessages : fallbackMessages;
      setConversationId(result?.conversationId || selectedId);
      setMessages(nextMessages);
      setIsChatStarted(nextMessages.length > 0);
      setActiveConversationMeta((current) => ({
        ...(current || entry),
        conversationId: result?.conversationId || selectedId,
        title: result?.title || current?.title || entry?.title || 'Untitled conversation',
        raw: result?.raw || current?.raw || entry?.raw,
      }));
      if ((result?.title || '').trim() || nextMessages.length > 0) {
        upsertConversationHistory({
          scope: 'dashboard',
          size: HISTORY_PAGE_SIZE,
          item: {
            conversationId: result?.conversationId || selectedId,
            title: result?.title || entry?.title || 'Untitled conversation',
            preview: nextMessages[nextMessages.length - 1]?.content || entry?.preview || '',
            updatedAt: Date.now(),
          },
        });
        syncHistoryFromCache();
      }
    } catch (error) {
      console.error('Failed to load conversation detail:', error);
      if (fallbackMessages.length > 0) {
        setMessages(fallbackMessages);
        setIsChatStarted(true);
      } else {
        setConversationId('');
        setActiveConversationMeta(null);
        setFailedConversation(entry);
      }
    } finally {
      setHistorySelectionLoadingId('');
    }
  };

  const handleHistoryScroll = (event) => {
    if (historyLoading || historyLoadingMore || !historyHasMore) return;
    const target = event.currentTarget;
    if ((target.scrollTop + target.clientHeight) < (target.scrollHeight - 36)) return;
    loadHistoryPage(historyNextPage);
  };

  useEffect(() => {
    syncHistoryFromCache();
  }, []);

  useEffect(() => {
    if (!isHistoryOpen) return undefined;
    const handlePointerDown = (event) => {
      if (!historyPanelRef.current) return;
      if (!historyPanelRef.current.contains(event.target)) {
        setIsHistoryOpen(false);
      }
    };
    const handleEscape = (event) => {
      if (event.key === 'Escape') {
        setIsHistoryOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isHistoryOpen]);

  return {
    isHistoryOpen, historyItems, historyLoading, historyLoadingMore, historyError, historyPanelRef, failedConversation,
    syncHistoryFromCache, loadHistoryPage, toggleHistoryMenu, handleNewConversation, handleSelectConversation, handleHistoryScroll,
  };
};

export default useConversationHistory;
