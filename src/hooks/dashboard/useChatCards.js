import { extractUiCards, mergeUniqueCards, buildUiActionStateKey } from '@/lib/chatUiEvents';
import { executeChatUiAction } from '@/services/chatUiActionService';
import { appendResultText } from '@/lib/dashboardChat';

/** Answers to the cards under a reply. `handleAction` runs the actions that are chat messages themselves. */
const useChatCards = (chat, { attachCardsToAssistant, handleAction }) => {
  const { setMessages, selectedBook, conversationIdRef } = chat;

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

  return { handleCardAction, handleHitlDecision };
};

export default useChatCards;
