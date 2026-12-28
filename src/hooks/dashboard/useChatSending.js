import { linkAccountFile } from '@/services/accountFilesService';
import { upsertConversationHistory } from '@/services/conversationHistoryService';
import { streamAirabookAI } from '@/lib/aiStream';
import { streamWebResearch } from '@/lib/webResearch';
import { extractConversationId, extractUiCards, mergeUniqueCards } from '@/lib/chatUiEvents';
import { HISTORY_PAGE_SIZE, appendStreamingText } from '@/lib/dashboardChat';

/**
 * Sends messages, research questions and "next step" actions, and writes the live reply into the messages.
 * `submissionPending` blocks a second send before React has rendered. A reply that is still arriving when the
 * page is left keeps running and lands in the conversation history.
 */
const useChatSending = (chat, { knowledgeRequest, uploadAccountId, syncHistoryFromCache }) => {
  const {
    prompt, setPrompt, setResearchMode, draftFiles, setDraftFiles, setFileUploadKey, messages, setMessages,
    setIsChatStarted, setIsSubmitting, selectedBook, setConversationId, activeConversationMeta, setActiveConversationMeta,
    historySelectionLoadingId, submissionPending, messagesRef, conversationIdRef,
  } = chat;

  const attachCardsToAssistant = (assistantId, eventName, payload) => {
    const cards = extractUiCards(eventName, payload);
    if (cards.length === 0) return;
    setMessages(prev => prev.map((msg) => (
      msg.id === assistantId
        ? { ...msg, uiCards: mergeUniqueCards(msg.uiCards, cards) }
        : msg
    )));
  };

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

  return { attachCardsToAssistant, submitPrompt, submitResearch, handleAction };
};

export default useChatSending;
