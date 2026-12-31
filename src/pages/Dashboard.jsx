import React, { Suspense, lazy, useState, useEffect, useRef, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import BookIdeas from '@/components/dashboard/BookIdeas';
import ChatMessage from '@/components/dashboard/ChatMessage';
import Composer from '@/components/dashboard/Composer';
import DashboardHeaderActions from '@/components/dashboard/DashboardHeaderActions';
import DashboardTalkView from '@/components/dashboard/DashboardTalkView';
import Talk3DErrorBoundary from '@/components/dashboard/talk3d/Talk3DErrorBoundary';
import useWebGLSupport from '@/components/dashboard/talk3d/useWebGLSupport';
import { ErrorState } from '@/components/app/PageStates';
import { useAuth } from '@/context/AuthContext';
import { useWorkspace } from '@/context/WorkspaceContext';
import useChatCards from '@/hooks/dashboard/useChatCards';
import useChatSending from '@/hooks/dashboard/useChatSending';
import useConversationHistory from '@/hooks/dashboard/useConversationHistory';
import useDashboardChat from '@/hooks/dashboard/useDashboardChat';
import useKnowledgeCollection from '@/hooks/dashboard/useKnowledgeCollection';
import { HeaderActionsSlot } from '@/layouts/frame/HeaderActions';
import { getVoiceAssistantUpgradeMessage, hasVoiceAssistantAccess } from '@/lib/billing';
import { cn } from '@/lib/utils';

const DashboardTalk3DView = lazy(() => import('@/components/dashboard/talk3d/DashboardTalk3DView'));

const Dashboard = () => {
  const workspace = useWorkspace();
  const location = useLocation();
  const { appUser, user } = useAuth();
  const [dashboardMode, setDashboardMode] = useState('chat');
  const [talkVisualMode] = useState('face');
  const { checked: webGLChecked, supported: webGLSupported } = useWebGLSupport();
  const messagesEndRef = useRef(null);
  const hasSubmittedInitialPrompt = useRef(false);
  const uploadAccountId = workspace?.account?.id || workspace?.personalAccount?.id || '';
  const knowledge = useKnowledgeCollection(workspace, user);
  const chat = useDashboardChat();
  const { prompt, setPrompt, researchMode, messages, isChatStarted, selectedBook, composerDisabled } = chat;
  const history = useConversationHistory(chat);
  const { syncHistoryFromCache, failedConversation, handleSelectConversation } = history;
  const { attachCardsToAssistant, submitPrompt, submitResearch, handleAction } = useChatSending(chat, {
    knowledgeRequest: knowledge.knowledgeRequest, uploadAccountId, syncHistoryFromCache,
  });
  const { handleCardAction, handleHitlDecision } = useChatCards(chat, { attachCardsToAssistant, handleAction });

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

  const surprise = () => submitPrompt("", { isSurprise: true });

  return (
    <div className={cn('flex h-[calc(100dvh-4rem)] flex-col overflow-hidden', dashboardMode === 'talk' && 'dashboard-talk-page')}>
      <HeaderActionsSlot screen="phone" className="flex shrink-0 justify-end border-b border-border bg-background px-3 py-1 md:hidden" />
      <DashboardHeaderActions
        history={history}
        chat={chat}
        mode={dashboardMode}
        onModeChange={handleDashboardModeChange}
        lockedModes={canUseVoiceAssistant ? {} : { talk: voiceUpgradeMessage }}
      />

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
        // Before a chat starts, the composer and the ideas scroll together. Afterwards this
        // wrapper disappears from the layout and only the conversation scrolls.
        <div className={isChatStarted ? 'contents' : 'flex min-h-0 flex-1 flex-col overflow-y-auto'}>
          <div className={isChatStarted ? 'flex-1 overflow-y-auto px-4 py-7' : 'hidden'}>
            <div className="mx-auto max-w-[720px] space-y-7">
              {messages.map((msg, idx) => (
                <ChatMessage
                  key={msg.id || idx}
                  msg={msg}
                  disabled={composerDisabled}
                  onAction={handleAction}
                  onCardAction={handleCardAction}
                  onDecision={handleHitlDecision}
                />
              ))}
              <div ref={messagesEndRef} />
            </div>
          </div>

          {/* The composer leads the page, then moves below the scrollable conversation. */}
          <div className={cn('w-full shrink-0 px-4', isChatStarted ? 'pb-2.5' : 'pb-14 pt-8 md:pt-[17vh]')}>
            <div className="isolate mx-auto w-full max-w-[720px]">
              {!isChatStarted && failedConversation && (
                <ErrorState
                  className="pb-7 pt-0"
                  title={`Couldn’t open “${failedConversation.title || 'Untitled conversation'}”`}
                  description="Check your connection and try again. A message you send now starts a new conversation."
                  onRetry={() => handleSelectConversation(failedConversation)}
                  retryTestId="conversation-retry"
                />
              )}
              {!isChatStarted && !failedConversation && (
                <div className="mb-7 text-center">
                  <h1 className="text-balance text-[32px] font-semibold leading-tight tracking-[-0.024em] text-foreground">
                    What do you want to create?
                  </h1>
                  <p className="mt-1.5 text-balance text-[16px] leading-6 text-muted-foreground">
                    Describe your book idea, and I'll help you bring it to life.
                  </p>
                </div>
              )}
              <Composer
                chat={chat}
                books={books}
                knowledge={knowledge}
                uploadAccountId={uploadAccountId}
                onSubmit={handleSubmit}
                onSurprise={surprise}
              />
              {!isChatStarted && <BookIdeas onPick={setPrompt} onSurprise={surprise} disabled={composerDisabled} />}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Dashboard;
