import React, { Suspense, lazy, useState, useEffect, useRef, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Send, Sparkles, BookText, X, History, Plus, Loader2, Globe2, Library, Check } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useWorkspace } from '@/context/WorkspaceContext';
import { streamAirabookAI } from '@/lib/aiStream';
import { streamWebResearch, WEB_RESEARCH_ENABLED } from '@/lib/webResearch';
import MessageContent from '@/components/chat/MessageContent';
import ResearchResult from '@/components/chat/ResearchResult';
import {
  extractConversationId,
  extractUiCards,
  mergeUniqueCards,
  buildUiActionStateKey,
} from '@/lib/chatUiEvents';
import { executeChatUiAction } from '@/services/chatUiActionService';
import StreamUiCards from '@/components/chat/StreamUiCards';
import FileUploadControl from '@/components/files/FileUploadControl';
import { linkAccountFile } from '@/services/accountFilesService';
import { knowledgeCollectionsOptions } from '@/services/enterpriseQueries';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import DashboardModeSwitch from '@/components/dashboard/DashboardModeSwitch';
import DashboardTalkView from '@/components/dashboard/DashboardTalkView';
import PublishedFeed from '@/components/publish/PublishedFeed';
import Talk3DErrorBoundary from '@/components/dashboard/talk3d/Talk3DErrorBoundary';
import useWebGLSupport from '@/components/dashboard/talk3d/useWebGLSupport';
import { getVoiceAssistantUpgradeMessage, hasVoiceAssistantAccess } from '@/lib/billing';
import {
  fetchConversationHistory,
  fetchConversationById,
  getConversationHistoryCache,
  upsertConversationHistory,
} from '@/services/conversationHistoryService';

const DashboardTalk3DView = lazy(() => import('@/components/dashboard/talk3d/DashboardTalk3DView'));
const HISTORY_PAGE_SIZE = 5;

const normalizeConversationRole = (role) => {
  if (role === 'assistant' || role === 'model') return 'model';
  if (role === 'system') return 'assistant';
  return 'user';
};

const normalizeHistoryConversationMessages = (entry) => {
  const source = entry?.raw || {};
  const list = Array.isArray(source?.messages)
    ? source.messages
    : (Array.isArray(source?.history) ? source.history : []);
  return list
    .map((item, index) => {
      const role = normalizeConversationRole(item?.role);
      const content = String(item?.content || item?.text || item?.message || '').trim();
      if (!content) return null;
      return {
        id: item?.id || `${entry?.conversationId || 'msg'}-${index + 1}`,
        role,
        content,
        actions: [],
      };
    })
    .filter(Boolean);
};

const formatHistoryTime = (ts) => {
  if (!ts) return '';
  const date = new Date(ts);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
};

const appendResultText = (baseText, extraText) => {
  const text = typeof extraText === 'string' ? extraText.trim() : '';
  if (!text) return baseText;
  const current = typeof baseText === 'string' ? baseText : '';
  if (current.includes(text)) return current;
  return current ? `${current}\n\n${text}` : text;
};

const appendStreamingText = (currentText, nextText) => `${currentText || ''}${nextText || ''}`;

const Dashboard = () => {
  const workspace = useWorkspace();
  const location = useLocation();
  const { appUser, user } = useAuth();
  const [prompt, setPrompt] = useState('');
  const [researchMode, setResearchMode] = useState(false);
  const [draftFiles, setDraftFiles] = useState([]);
  const [fileUploadKey, setFileUploadKey] = useState(0);
  const [messages, setMessages] = useState([]);
  const [isChatStarted, setIsChatStarted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectedBook, setSelectedBook] = useState(null);
  const [dashboardMode, setDashboardMode] = useState('chat');
  const [conversationId, setConversationId] = useState('');
  const [activeConversationMeta, setActiveConversationMeta] = useState(null);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [historyItems, setHistoryItems] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyLoadingMore, setHistoryLoadingMore] = useState(false);
  const [historyHasMore, setHistoryHasMore] = useState(true);
  const [historyNextPage, setHistoryNextPage] = useState(1);
  const [historySelectionLoadingId, setHistorySelectionLoadingId] = useState('');
  const [historyError, setHistoryError] = useState('');
  const [feedScrolled, setFeedScrolled] = useState(false);
  const [talkVisualMode] = useState('face');
  const { checked: webGLChecked, supported: webGLSupported } = useWebGLSupport();
  const messagesEndRef = React.useRef(null);
  const hasSubmittedInitialPrompt = React.useRef(false);
  const submissionPending = useRef(false);
  const messagesRef = useRef(messages);
  const conversationIdRef = useRef(conversationId);
  const uploadAccountId = workspace?.account?.id || workspace?.personalAccount?.id || '';
  // Only enterprise workspaces have a knowledge base. Never fall back to the personal account here:
  // the backend checks workspace access for this ID.
  const knowledgeAccountId = workspace?.mode === 'enterprise' ? (workspace?.account?.id || '') : '';
  const [selectedCollectionId, setSelectedCollectionId] = useState('');
  const collectionsQuery = useQuery({
    ...knowledgeCollectionsOptions(user?.uid, knowledgeAccountId),
    enabled: Boolean(knowledgeAccountId && user?.uid),
  });
  const collections = collectionsQuery.data || [];
  const selectedCollection = collections.find((item) => item.id === selectedCollectionId) || null;
  const knowledgeRequest = knowledgeAccountId
    ? { workspaceAccountId: knowledgeAccountId, workspaceGroupId: selectedCollection?.id }
    : {};
  const historyPanelRef = useRef(null);

  useEffect(() => {
    setSelectedCollectionId('');
  }, [knowledgeAccountId]);
  const composerDisabled = isSubmitting || Boolean(historySelectionLoadingId);

  const attachCardsToAssistant = (assistantId, eventName, payload) => {
    const cards = extractUiCards(eventName, payload);
    if (cards.length === 0) return;
    setMessages(prev => prev.map((msg) => (
      msg.id === assistantId
        ? { ...msg, uiCards: mergeUniqueCards(msg.uiCards, cards) }
        : msg
    )));
  };

  const setMessageActionState = (messageId, cardId, actionId, nextState) => {
    const actionKey = buildUiActionStateKey(cardId, actionId);
    setMessages(prev => prev.map((msg) => (
      msg.id === messageId
        ? {
          ...msg,
          uiActionState: {
            ...(msg.uiActionState || {}),
            [actionKey]: nextState,
          },
        }
        : msg
    )));
  };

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
        setMessages([]);
        setIsChatStarted(false);
        setHistoryError(error?.message || 'Failed to load this conversation.');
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

  // Extract books from appUser
  const books = appUser?.accessibleBookIds ? appUser.accessibleBookIds.map(item => {
    if (typeof item === 'string') {
      return { bookId: item, title: 'Untitled Book' };
    }
    return item;
  }) : [];
  const voiceBookId = selectedBook?.bookId || books[0]?.bookId || null;
  const canUseVoiceAssistant = hasVoiceAssistantAccess(appUser?.billing);
  const voiceUpgradeMessage = getVoiceAssistantUpgradeMessage(appUser?.billing);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  useEffect(() => {
    // A new layout starts at the top without firing a scroll event.
    setFeedScrolled(false);
  }, [isChatStarted, dashboardMode]);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    conversationIdRef.current = conversationId;
  }, [conversationId]);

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

  useEffect(() => {
    if (!canUseVoiceAssistant && dashboardMode === 'talk') {
      setDashboardMode('chat');
    }
  }, [canUseVoiceAssistant, dashboardMode]);

  const handleDashboardModeChange = useCallback((nextMode) => {
    if (nextMode === 'talk' && !canUseVoiceAssistant) {
      return;
    }
    setDashboardMode(nextMode);
  }, [canUseVoiceAssistant]);

  const submitPrompt = async (promptText, options = {}) => {
    const isSurprise = options.isSurprise || false;

    // For surprise mode, allow empty prompt
    if (!isSurprise && !promptText.trim()) return;
    if (submissionPending.current || historySelectionLoadingId) return;
    submissionPending.current = true;

    // Display user-friendly message in chat for surprise mode
    const displayContent = isSurprise ? "Surprise me with a creative book idea!" : promptText;
    const attachments = draftFiles.filter((file) => file?.id);
    const userMessage = { role: 'user', content: displayContent, attachments };
    const assistantId = typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `assistant-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    const assistantMessage = {
      id: assistantId,
      role: 'model',
      content: '',
      streamingContent: '',
      isStreaming: true,
      sources: [],
      actions: [],
    };
    setMessages(prev => [...prev, userMessage, assistantMessage]);
    setPrompt('');
    setResearchMode(false);
    setDraftFiles([]);
    setFileUploadKey((current) => current + 1);
    setIsChatStarted(true);
    setIsSubmitting(true);

    try {
      // Prepare history for backend (including the new message)
      const history = [...messages, userMessage];

      await streamAirabookAI({
        messages: history,
        scope:'dashboard',
        bookId: selectedBook?.bookId,
        ...knowledgeRequest,
        isSurprise,
        conversationId: conversationIdRef.current,
        bookContext: selectedBook ? { bookId: selectedBook.bookId, title: selectedBook.title } : null,
        onChunk: (text) => {
          setMessages(prev => prev.map(msg => (
            msg.id === assistantId
              ? { ...msg, streamingContent: appendStreamingText(msg.streamingContent, text), isStreaming: true }
              : msg
          )));
        },
        onDone: (data) => {
          const resolvedConversationId = extractConversationId(data);
          const effectiveConversationId = resolvedConversationId || conversationIdRef.current;
          if (resolvedConversationId) {
            setConversationId(resolvedConversationId);
          }
          if (effectiveConversationId) {
            attachments.forEach((file) => linkAccountFile({ accountId: uploadAccountId, fileId: file.id, reference: { type: 'conversation', conversationId: effectiveConversationId } }).catch((error) => console.warn('Could not link uploaded file to conversation:', error?.message || error)));
            const historyEntry = {
              conversationId: effectiveConversationId,
              title: data?.title || userMessage.content || 'Untitled conversation',
              preview: data?.text || userMessage.content || '',
              updatedAt: Date.now(),
            };
            upsertConversationHistory({
              scope: 'dashboard',
              size: HISTORY_PAGE_SIZE,
              item: historyEntry,
            });
            syncHistoryFromCache();
            setActiveConversationMeta((current) => (
              current?.conversationId === effectiveConversationId
                ? { ...current, ...historyEntry }
                : historyEntry
            ));
          }
          const doneCards = extractUiCards('done', data);
          setMessages(prev => prev.map(msg => (
            msg.id === assistantId
              ? {
                ...msg,
                content: data?.text || msg.content || msg.streamingContent || '',
                isStreaming: false,
                sources: data?.sources || msg.sources,
                actions: data?.actions || [],
                actionPrompt: data?.actionPrompt || '',
                uiCards: mergeUniqueCards(msg.uiCards, doneCards),
              }
              : msg
          )));
        },
        onEvent: (eventName, payload) => {
          attachCardsToAssistant(assistantId, eventName, payload);
        },
        onError: () => {
          setMessages(prev => prev.map(msg => (
            msg.id === assistantId
              ? { ...msg, content: "I'm sorry, I encountered an error. Please try again.", isStreaming: false }
              : msg
          )));
        },
      });
    } catch (error) {
      console.error('Error submitting prompt:', error);
      setMessages(prev => prev.map(msg => (
        msg.id === assistantId
          ? { ...msg, content: "I'm sorry, I encountered an error. Please try again.", isStreaming: false }
          : msg
      )));
    } finally {
      submissionPending.current = false;
      setIsSubmitting(false);
    }
  };

  const submitResearch = async () => {
    const query = prompt.trim();
    if (!query || submissionPending.current || historySelectionLoadingId) return;

    submissionPending.current = true;
    const assistantId = globalThis.crypto?.randomUUID?.() || `research-${Date.now()}`;
    setMessages((previous) => [
      ...previous,
      { role: 'user', content: query, isResearch: true },
      { id: assistantId, role: 'model', content: '', isStreaming: true, isResearch: true },
    ]);
    setIsChatStarted(true);
    setIsSubmitting(true);

    try {
      const { content, research, conversationId: resolvedConversationId } = await streamWebResearch(
        query, conversationIdRef.current,
      );
      setMessages((previous) => previous.map((message) => (
        message.id === assistantId ? { ...message, content, research, isStreaming: false } : message
      )));
      if (research) {
        if (resolvedConversationId) {
          setConversationId(resolvedConversationId);
          setActiveConversationMeta((current) => current || { conversationId: resolvedConversationId, title: query });
        }
        setResearchMode(false);
        setPrompt('');
      }
    } finally {
      submissionPending.current = false;
      setIsSubmitting(false);
    }
  };

  const handleAction = async (messageId, action = {}) => {
    if (submissionPending.current || historySelectionLoadingId) return;
    const actionId = typeof action === 'string' ? action : action.id;
    if (actionId === 'deny_generate_chapter') {
      setMessages(prev => prev.map(msg => (
        msg.id === messageId ? { ...msg, actions: [], actionPrompt: '' } : msg
      )));
      return;
    }

    if (actionId !== 'generate_chapter' && actionId !== 'create_book') return;

    submissionPending.current = true;
    setIsSubmitting(true);
    const userMessage = { role: 'user', content: actionId === 'create_book' ? 'Create this book.' : 'Generate this chapter.' };
    const assistantId = typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `assistant-${Date.now()}-${Math.random().toString(16).slice(2)}`;

    setMessages(prev => ([
      ...prev.map(msg => (
        msg.id === messageId ? { ...msg, actions: [], actionPrompt: '' } : msg
      )),
      userMessage,
      { id: assistantId, role: 'model', content: '', streamingContent: '', isStreaming: true, sources: [], actions: [] },
    ]));

    try {
      const history = messagesRef.current;
      await streamAirabookAI({
        messages: history,
        action: actionId,
        scope: 'dashboard',
        bookId: selectedBook?.bookId,
        ...knowledgeRequest,
        conversationId: conversationIdRef.current,
        onChunk: (text) => {
          setMessages(prev => prev.map(msg => (
            msg.id === assistantId
              ? { ...msg, streamingContent: appendStreamingText(msg.streamingContent, text), isStreaming: true }
              : msg
          )));
        },
        onDone: (data) => {
          const resolvedConversationId = extractConversationId(data);
          const effectiveConversationId = resolvedConversationId || conversationIdRef.current;
          if (resolvedConversationId) {
            setConversationId(resolvedConversationId);
          }
          if (effectiveConversationId) {
            const historyEntry = {
              conversationId: effectiveConversationId,
              title: activeConversationMeta?.title || (actionId === 'create_book' ? 'Create book workflow' : 'Chapter generation workflow'),
              preview: data?.text || (actionId === 'create_book' ? 'Book creation requested.' : 'Chapter generation requested.'),
              updatedAt: Date.now(),
            };
            upsertConversationHistory({
              scope: 'dashboard',
              size: HISTORY_PAGE_SIZE,
              item: historyEntry,
            });
            syncHistoryFromCache();
            setActiveConversationMeta((current) => (
              current?.conversationId === effectiveConversationId
                ? { ...current, ...historyEntry }
                : historyEntry
            ));
          }
          const doneCards = extractUiCards('done', data);
          setMessages(prev => prev.map(msg => (
            msg.id === assistantId
              ? {
                ...msg,
                content: data?.text || msg.content || msg.streamingContent || '',
                isStreaming: false,
                sources: data?.sources || msg.sources,
                actions: data?.actions || [],
                actionPrompt: data?.actionPrompt || '',
                uiCards: mergeUniqueCards(msg.uiCards, doneCards),
              }
              : msg
          )));
        },
        onEvent: (eventName, payload) => {
          attachCardsToAssistant(assistantId, eventName, payload);
        },
        onError: () => {
          setMessages(prev => prev.map(msg => (
            msg.id === assistantId
              ? { ...msg, content: "I'm sorry, I couldn't generate the chapter. Please try again.", isStreaming: false }
              : msg
          )));
        },
      });
    } catch (error) {
      console.error('Generate chapter error:', error);
      setMessages(prev => prev.map(msg => (
        msg.id === assistantId
          ? { ...msg, content: "I'm sorry, I couldn't generate the chapter. Please try again.", isStreaming: false }
          : msg
      )));
    } finally {
      submissionPending.current = false;
      setIsSubmitting(false);
    }
  };

  const handleCardAction = async (messageId, card, action) => {
    const actionId = action?.id || 'action';
    const actionKey = buildUiActionStateKey(card?.id, actionId);
    if (!action?.endpoint && !action?.link && !action?.bodyTemplate && !action?.body) {
      if (actionId === 'generate_chapter' || actionId === 'create_book' || actionId === 'deny_generate_chapter') {
        await handleAction(messageId, action);
        return;
      }
      setMessages(prev => prev.map((msg) => (
        msg.id === messageId
          ? {
            ...msg,
            uiActionState: {
              ...(msg.uiActionState || {}),
              [actionKey]: { status: 'error', message: 'No endpoint configured for this action.' },
            },
          }
          : msg
      )));
      return;
    }
    setMessageActionState(messageId, card?.id, actionId, { status: 'pending', message: '' });

    try {
      const result = await executeChatUiAction({
        action,
        card,
        context: {
          conversationId: conversationIdRef.current,
          bookId: selectedBook?.bookId || '',
          source: 'dashboard',
          messageId,
          cardId: card?.id,
          interactionId: card?.payload?.interactionId || '',
          runId: card?.payload?.runId || '',
          responsePath: card?.payload?.responsePath || '',
          hitlContext: card?.payload?.context || {},
        },
        onEvent: (eventName, payload) => {
          attachCardsToAssistant(messageId, eventName, payload);
        },
      });
      const resultCards = extractUiCards('action_result', result?.payload || {});
      const hasCards = resultCards.length > 0;
      setMessages(prev => prev.map((msg) => (
        msg.id === messageId
          ? {
            ...msg,
            content: hasCards ? msg.content : appendResultText(msg.content, result?.message),
            uiCards: mergeUniqueCards(msg.uiCards, resultCards),
            uiActionState: {
              ...(msg.uiActionState || {}),
              [actionKey]: { status: 'success', message: result?.message || 'Acknowledged.' },
            },
          }
          : msg
      )));
    } catch (error) {
      setMessages(prev => prev.map((msg) => (
        msg.id === messageId
          ? {
            ...msg,
            uiActionState: {
              ...(msg.uiActionState || {}),
              [actionKey]: { status: 'error', message: error?.message || 'Action failed.' },
            },
          }
          : msg
      )));
    }
  };

  const handleHitlDecision = async (messageId, card, option, selectedIndex) => {
    const optionId = option?.id || String(selectedIndex + 1);
    const actionKey = buildUiActionStateKey(card?.id, optionId);
    setMessageActionState(messageId, card?.id, optionId, { status: 'pending', message: '' });

    try {
      const result = await executeChatUiAction({
        action: {
          id: optionId,
          label: option?.label || `Option ${selectedIndex + 1}`,
          method: 'POST',
          endpoint: card?.payload?.responsePath || '',
          bodyTemplate: {
            action: 'human_in_loop_response',
            interactionId: '{{interactionId}}',
            runId: '{{runId}}',
            conversationId: '{{conversationId}}',
            source: 'dashboard',
            selectedIndex: '{{selectedIndex}}',
            selectedOption: '{{selectedOption}}',
            context: '{{hitlContext}}',
          },
        },
        card,
        context: {
          conversationId: conversationIdRef.current,
          bookId: selectedBook?.bookId || '',
          source: 'dashboard',
          messageId,
          cardId: card?.id,
          interactionId: card?.payload?.interactionId || '',
          runId: card?.payload?.runId || '',
          responsePath: card?.payload?.responsePath || '',
          selectedIndex,
          selectedOption: option || {},
          hitlContext: card?.payload?.context || {},
        },
        onEvent: (eventName, payload) => {
          attachCardsToAssistant(messageId, eventName, payload);
        },
      });
      const resultCards = extractUiCards('hitl_decision', result?.payload || {});
      const hasCards = resultCards.length > 0;
      setMessages(prev => prev.map((msg) => (
        msg.id === messageId
          ? {
            ...msg,
            content: hasCards ? msg.content : appendResultText(msg.content, result?.message),
            uiCards: mergeUniqueCards(msg.uiCards, resultCards),
            uiActionState: {
              ...(msg.uiActionState || {}),
              [actionKey]: { status: 'success', message: result?.message || 'Decision recorded.' },
            },
          }
          : msg
      )));
    } catch (error) {
      setMessages(prev => prev.map((msg) => (
        msg.id === messageId
          ? {
            ...msg,
            uiActionState: {
              ...(msg.uiActionState || {}),
              [actionKey]: { status: 'error', message: error?.message || 'Decision failed.' },
            },
          }
          : msg
      )));
    }
  };

  useEffect(() => {
    if (location.state?.prompt && !hasSubmittedInitialPrompt.current) {
      const initialPrompt = location.state.prompt;
      hasSubmittedInitialPrompt.current = true;
      submitPrompt(initialPrompt);
      // Optional: clear location state
      window.history.replaceState({}, document.title);
    }
  }, [location.state]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (researchMode) submitResearch();
    else submitPrompt(prompt);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      handleSubmit(e);
    }
  };

  const canSend = Boolean(prompt.trim()) && !composerDisabled;

  return (
    <div className={`relative flex flex-col h-[calc(100vh-4rem)] overflow-hidden ${dashboardMode === 'talk' ? 'dashboard-talk-page' : 'bg-white'}`}>
      <div ref={historyPanelRef} className={`absolute right-4 top-4 z-20 sm:right-8 ${feedScrolled && !isChatStarted && dashboardMode === 'chat' && !isHistoryOpen ? 'invisible' : ''}`}>
        <div className="dashboard-top-controls">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className={`dashboard-history-toggle ${isHistoryOpen ? 'dashboard-history-toggle-active' : ''}`}
            onClick={toggleHistoryMenu}
            title="Conversation history"
            aria-expanded={isHistoryOpen}
            aria-label="Conversation history"
          >
            <History className="h-4 w-4" />
          </Button>
          <DashboardModeSwitch
            mode={dashboardMode}
            onModeChange={handleDashboardModeChange}
            lockedModes={canUseVoiceAssistant ? {} : { talk: voiceUpgradeMessage }}
          />
        </div>

        {isHistoryOpen && (
          <div className="dashboard-history-popover" role="dialog" aria-label="Conversation history">
            <div className="dashboard-history-popover-head">
              <div>
                <div className="dashboard-history-title">Recent conversations</div>
                <div className="dashboard-history-subtitle">Page size: {HISTORY_PAGE_SIZE}</div>
              </div>
              <Button
                type="button"
                size="sm"
                variant="appOutline"
                className="h-7 px-2 text-[11px]"
                onClick={handleNewConversation}
                disabled={composerDisabled}
              >
                <Plus className="h-3.5 w-3.5 mr-1" />
                New
              </Button>
            </div>

            <div className="dashboard-history-list" onScroll={handleHistoryScroll}>
              {historyLoading ? (
                <div className="dashboard-history-state">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Loading history...
                </div>
              ) : historyError ? (
                <div className="dashboard-history-state dashboard-history-state-error">
                  {historyError}
                  <Button
                    type="button"
                    size="sm"
                    variant="appOutline"
                    className="h-7 px-2 text-[11px] mt-2"
                    onClick={() => loadHistoryPage(1, { force: true })}
                  >
                    Retry
                  </Button>
                </div>
              ) : historyItems.length === 0 ? (
                <div className="dashboard-history-state">No conversations yet. Start a new one.</div>
              ) : (
                historyItems.map((entry) => {
                  const entryConversationId = String(entry?.conversationId || entry?.id || '').trim();
                  const isActive = Boolean(conversationId) && conversationId === entryConversationId;
                  const isSelecting = historySelectionLoadingId === entryConversationId;
                  return (
                    <button
                      key={entry.id}
                      type="button"
                      className={`dashboard-history-item ${isActive ? 'dashboard-history-item-active' : ''}`}
                      disabled={composerDisabled}
                      onClick={() => handleSelectConversation(entry)}
                    >
                      <div className="dashboard-history-item-title">{entry.title || 'Untitled conversation'}</div>
                      {entry.preview ? (
                        <div className="dashboard-history-item-preview">{entry.preview}</div>
                      ) : null}
                      <div className="dashboard-history-item-meta">
                        {isSelecting ? (
                          <span className="inline-flex items-center gap-1.5">
                            <Loader2 className="h-3 w-3 animate-spin" />
                            Loading...
                          </span>
                        ) : (entry.updatedAt ? formatHistoryTime(entry.updatedAt) : 'Recently updated')}
                      </div>
                    </button>
                  );
                })
              )}

              {historyLoadingMore ? (
                <div className="dashboard-history-state dashboard-history-state-inline">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Loading more...
                </div>
              ) : null}
            </div>
          </div>
        )}
      </div>

      {dashboardMode === 'talk' ? (
        webGLChecked && webGLSupported ? (
          <Talk3DErrorBoundary
            fallback={<DashboardTalkView initialVisualMode={talkVisualMode} bookId={voiceBookId} />}
          >
            <Suspense fallback={<DashboardTalkView initialVisualMode={talkVisualMode} bookId={voiceBookId} />}>
              <DashboardTalk3DView bookId={voiceBookId} />
            </Suspense>
          </Talk3DErrorBoundary>
        ) : (
          <DashboardTalkView initialVisualMode={talkVisualMode} bookId={voiceBookId} />
        )
      ) : (
        // Before a chat starts, the composer and the published feed scroll together. Afterwards this
        // wrapper disappears from the layout and only the conversation scrolls.
        // The floating controls hide while the feed is scrolled, so they never cover a card.
        <div
          className={isChatStarted ? 'contents' : 'flex min-h-0 flex-1 flex-col overflow-y-auto'}
          onScroll={(event) => { if (event.target === event.currentTarget) setFeedScrolled(event.currentTarget.scrollTop > 48); }}
        >
          {/* Chat History Area */}
          <div className={isChatStarted ? 'flex-1 overflow-y-auto p-4 sm:p-8' : 'hidden'}>
            <div className="max-w-3xl mx-auto space-y-6">
              {messages.map((msg, idx) => (
                <div key={msg.id || idx} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`
                      min-w-0 max-w-[90%] break-words rounded-2xl px-4 py-4 text-lg leading-relaxed sm:max-w-[80%] sm:px-6
                      ${msg.role === 'user'
                        ? 'bg-app-gray-100 text-app-gray-900 rounded-br-sm'
                        : 'bg-white text-app-gray-900 border border-app-gray-100 shadow-sm rounded-bl-sm'}
                    `}
                  >
                    {msg.isResearch && msg.role === 'user' && (
                      <div className="mb-1 flex items-center gap-1.5 text-xs font-medium text-app-gray-500">
                        <Globe2 aria-hidden="true" className="h-3.5 w-3.5" />
                        Online research
                      </div>
                    )}
                    {msg.isResearch && msg.role === 'model' ? (
                      msg.research ? <ResearchResult result={msg.research} /> : (
                        <p role="status">{msg.isStreaming ? 'Searching the web…' : msg.content}</p>
                      )
                    ) : (
                      <MessageContent
                        content={msg.content}
                        streamingContent={msg.streamingContent}
                        isStreaming={msg.isStreaming}
                      />
                    )}
                    {msg.attachments?.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{msg.attachments.map((file) => <span key={file.id} className="rounded-lg border border-app-gray-200 bg-white/70 px-2.5 py-1.5 text-xs">📄 {file.name || file.fileName}</span>)}</div>}
                    {msg.attachments?.length > 0 && <p className="mt-2 text-xs text-app-gray-500">Saved for future processing. Aira has not read these files.</p>}
                    {msg.sources && msg.sources.length > 0 && (
                      <div className="mt-3 pt-3 border-t border-gray-100 text-sm text-gray-500">
                        <p className="font-medium mb-1">Sources:</p>
                        <div className="flex flex-wrap gap-2">
                          {msg.sources.map((source, i) => (
                            <span key={i} className="bg-gray-50 px-2 py-1 rounded border border-gray-200 text-xs">
                              {source.shortNote}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                    {msg.actions && msg.actions.length > 0 && (
                      <div className="mt-4 rounded-xl border border-gray-100 bg-gray-50 p-3 text-sm text-gray-600">
                        <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                          {msg.actionPrompt || 'Next step'}
                        </p>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {msg.actions.map((action) => (
                            <Button
                              key={action.id}
                              type="button"
                              size="sm"
                              variant={action.id === 'generate_chapter' || action.id === 'create_book' ? 'appPrimary' : 'appOutline'}
                              onClick={() => handleAction(msg.id, action)}
                              disabled={composerDisabled}
                              className="h-8 px-3 text-xs"
                            >
                              {action.label}
                            </Button>
                          ))}
                        </div>
                      </div>
                    )}
                    {msg.uiCards && msg.uiCards.length > 0 && (
                      <StreamUiCards
                        cards={msg.uiCards}
                        actionState={msg.uiActionState || {}}
                        onAction={(card, action) => handleCardAction(msg.id, card, action)}
                        onDecision={(card, option, index) => handleHitlDecision(msg.id, card, option, index)}
                      />
                    )}
                  </div>
                </div>
              ))}
              <div ref={messagesEndRef} />
            </div>
          </div>

          {/* The composer leads the page, then moves below the scrollable conversation. */}
          <div
            className={`
              w-full shrink-0
              ${isChatStarted
                ? 'relative pb-4 sm:pb-8'
                : 'flex min-h-[78%] flex-col justify-center pb-10 pt-20'}
            `}
          >
            <div className="max-w-5xl mx-auto px-4 sm:px-8 w-full">
              {/* Header - Only visible when NOT chat started */}
              <div className={`text-center space-y-2 mb-8 transition-opacity duration-300 ${isChatStarted ? 'opacity-0 hidden' : 'opacity-100'}`}>
                <h1 className="text-3xl sm:text-4xl font-semibold text-app-gray-900 tracking-tight">
                  What do you want to create?
                </h1>
                <p className="text-app-gray-500 text-lg">
                  Describe your book idea, and I'll help you bring it to life.
                </p>
              </div>

              {/* Input Box */}
              <div className="w-full relative group">
                <div className={`absolute -inset-1 bg-gradient-to-r from-app-iris via-purple-500 to-pink-500 rounded-2xl opacity-20 transition duration-500 blur-lg ${isChatStarted ? 'group-hover:opacity-20' : 'group-hover:opacity-30'}`}></div>
                <div className="relative bg-white rounded-2xl shadow-2xl border border-app-gray-100 overflow-hidden matrix-surface matrix-neon-outline">
                  <form onSubmit={handleSubmit} className="flex flex-col">
                    {/* Selected Book Badge */}
                    {selectedBook && (
                      <div className="px-6 pt-4 pb-2">
                        <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-app-iris/10 text-app-iris rounded-lg text-sm">
                          <BookText className="h-3.5 w-3.5" />
                          <span className="font-medium">{selectedBook.title}</span>
                          <button
                            type="button"
                            onClick={() => setSelectedBook(null)}
                            className="ml-1 hover:bg-app-iris/20 rounded-full p-0.5 transition-colors"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    )}

                    {conversationId && (
                      <div className="px-6 pb-2">
                        <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-app-violet/10 text-app-violet rounded-lg text-sm">
                          <History className="h-3.5 w-3.5" />
                          <span className="font-medium truncate max-w-[280px]">
                            {activeConversationMeta?.title || 'Continuing selected conversation'}
                          </span>
                          <button
                            type="button"
                            onClick={handleNewConversation}
                            className="ml-1 hover:bg-app-violet/20 rounded-full p-0.5 transition-colors"
                            title="Start new conversation"
                            disabled={composerDisabled}
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    )}

                    <textarea
                      value={prompt}
                      onChange={(e) => setPrompt(e.target.value)}
                      onKeyDown={handleKeyDown}
                      aria-label="Message Aira"
                      placeholder={isChatStarted ? "Reply to Airabook..." : "e.g. A children's book about a brave little toaster who travels to Mars..."}
                      className={`
                        flex-1 w-full p-6 text-lg text-app-gray-900 placeholder:text-app-gray-400 resize-none focus:outline-none bg-transparent
                        ${isChatStarted ? 'min-h-[50px] max-h-[120px]' : 'min-h-[140px]'}
                      `}
                      disabled={composerDisabled}
                      autoFocus
                    />

                    <div className="flex items-center justify-between gap-2 px-3 py-3 bg-app-gray-50/50 border-t border-app-gray-100 sm:px-4">
                      <div className="flex flex-wrap items-center gap-1 sm:gap-2">
                        <FileUploadControl
                          key={fileUploadKey}
                          accountId={uploadAccountId}
                          scope="conversation"
                          onChange={setDraftFiles}
                          compact
                          disabled={composerDisabled}
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => submitPrompt("", { isSurprise: true })}
                          disabled={composerDisabled}
                          className="text-app-gray-500 hover:text-app-iris hover:bg-app-iris/10 rounded-full px-3"
                        >
                          <Sparkles className="h-4 w-4 mr-2" />
                          Surprise me
                        </Button>

                        {/* Add Context Dropdown */}
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={composerDisabled || books.length === 0}
                              className="text-app-gray-500 hover:text-app-iris hover:bg-app-iris/10 rounded-full px-3"
                            >
                              <BookText className="h-4 w-4 mr-2" />
                              Add Context
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="start" className="w-56 max-h-64 overflow-y-auto">
                            {books.length === 0 ? (
                              <div className="px-2 py-3 text-sm text-app-gray-500 text-center">
                                No books available
                              </div>
                            ) : (
                              books.map((book) => (
                                <DropdownMenuItem
                                  key={book.bookId}
                                  onClick={() => setSelectedBook(book)}
                                  className="cursor-pointer"
                                >
                                  <BookText className="h-4 w-4 mr-2" />
                                  {book.title}
                                </DropdownMenuItem>
                              ))
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                        {knowledgeAccountId && (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                disabled={composerDisabled}
                                title="Choose which knowledge collection Aira searches"
                                data-testid="dashboard-knowledge-collection"
                                className="max-w-[220px] text-app-gray-500 hover:text-app-iris hover:bg-app-iris/10 rounded-full px-3"
                              >
                                <Library aria-hidden="true" className="h-4 w-4 mr-2 shrink-0" />
                                <span className="truncate">{selectedCollection ? selectedCollection.name : 'All collections'}</span>
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="start" className="w-64 max-h-64 overflow-y-auto">
                              <DropdownMenuItem onClick={() => setSelectedCollectionId('')} className="cursor-pointer">
                                <Check aria-hidden="true" className={`h-4 w-4 mr-2 ${selectedCollection ? 'invisible' : ''}`} />
                                All collections
                              </DropdownMenuItem>
                              {collectionsQuery.isPending ? (
                                <div className="px-2 py-3 text-sm text-app-gray-500 text-center">Loading collections…</div>
                              ) : collectionsQuery.isError ? (
                                <div className="px-2 py-3 text-sm text-app-gray-500 text-center">Couldn't load collections</div>
                              ) : collections.length === 0 ? (
                                <div className="px-2 py-3 text-sm text-app-gray-500 text-center">No collections yet</div>
                              ) : (
                                collections.map((item) => (
                                  <DropdownMenuItem
                                    key={item.id}
                                    onClick={() => setSelectedCollectionId(item.id)}
                                    className="cursor-pointer"
                                  >
                                    <Check aria-hidden="true" className={`h-4 w-4 mr-2 shrink-0 ${item.id === selectedCollectionId ? '' : 'invisible'}`} />
                                    <span className="truncate">{item.name}</span>
                                  </DropdownMenuItem>
                                ))
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        )}
                        {WEB_RESEARCH_ENABLED && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            aria-pressed={researchMode}
                            title="Use Send to search Google with your message"
                            disabled={composerDisabled}
                            onClick={() => setResearchMode((active) => !active)}
                            className="gap-2 rounded-full px-3 aria-pressed:text-app-iris aria-pressed:ring-1 aria-pressed:ring-inset aria-pressed:ring-app-iris"
                          >
                            <Globe2 aria-hidden="true" className="h-4 w-4" />
                            Research online
                          </Button>
                        )}
                      </div>

                      <Button
                        type="submit"
                        variant="appPrimary"
                        disabled={!canSend}
                        className={`
                          h-11 shrink-0 rounded-pill px-4 transition-all duration-200 sm:px-5
                          ${canSend
                            ? ''
                            : 'bg-app-gray-200 text-app-gray-400 border-transparent shadow-none cursor-not-allowed'}
                        `}
                      >
                        {isSubmitting ? (
                          <span className="flex items-center gap-2">
                            <div className="h-4 w-4 border-2 border-current/30 border-t-current rounded-full animate-spin" />
                            Thinking...
                          </span>
                        ) : (
                          <span className="flex items-center gap-2">
                            Send
                            <Send className="h-4 w-4" />
                          </span>
                        )}
                      </Button>
                    </div>
                  </form>
                </div>
              </div>

              {/* Book ideas for the empty chat composer. */}
              <div className={`mt-8 grid grid-cols-1 sm:grid-cols-3 gap-3 w-full text-sm transition-opacity duration-300 ${isChatStarted ? 'opacity-0 hidden' : 'opacity-100'}`}>
                {[
                  "A mystery novel set in 1920s Paris",
                  "A sci-fi guide to galaxy hitchhiking",
                  "A cookbook for college students"
                ].map((suggestion, i) => (
                  <button
                    key={i}
                    onClick={() => setPrompt(suggestion)}
                    className="px-4 py-3 rounded-xl bg-app-gray-50 hover:bg-app-gray-100 text-app-gray-600 hover:text-app-gray-900 text-left transition-colors border border-transparent hover:border-app-gray-200 truncate"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          </div>
          {!isChatStarted && workspace?.mode !== 'enterprise' && <PublishedFeed />}
        </div>
      )}
    </div>
  );
};

export default Dashboard;
