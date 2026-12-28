import { useEffect, useRef, useState } from 'react';

/** What the dashboard chat, its history and its composer share. The refs let running replies read the newest values. */
const useDashboardChat = () => {
  const [prompt, setPrompt] = useState('');
  const [researchMode, setResearchMode] = useState(false);
  const [draftFiles, setDraftFiles] = useState([]);
  const [fileUploadKey, setFileUploadKey] = useState(0);
  const [messages, setMessages] = useState([]);
  const [isChatStarted, setIsChatStarted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectedBook, setSelectedBook] = useState(null);
  const [conversationId, setConversationId] = useState('');
  const [activeConversationMeta, setActiveConversationMeta] = useState(null);
  const [historySelectionLoadingId, setHistorySelectionLoadingId] = useState('');
  const submissionPending = useRef(false);
  const messagesRef = useRef(messages);
  const conversationIdRef = useRef(conversationId);
  const composerDisabled = isSubmitting || Boolean(historySelectionLoadingId);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    conversationIdRef.current = conversationId;
  }, [conversationId]);

  return {
    prompt, setPrompt, researchMode, setResearchMode, draftFiles, setDraftFiles, fileUploadKey, setFileUploadKey,
    messages, setMessages, isChatStarted, setIsChatStarted, isSubmitting, setIsSubmitting, selectedBook, setSelectedBook,
    conversationId, setConversationId, activeConversationMeta, setActiveConversationMeta,
    historySelectionLoadingId, setHistorySelectionLoadingId, submissionPending, messagesRef, conversationIdRef, composerDisabled,
  };
};

export default useDashboardChat;
