export const HISTORY_PAGE_SIZE = 5;

const normalizeConversationRole = (role) => {
  if (role === 'assistant' || role === 'model') return 'model';
  if (role === 'system') return 'assistant';
  return 'user';
};

export const normalizeHistoryConversationMessages = (entry) => {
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

export const formatHistoryTime = (ts) => {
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

export const appendResultText = (baseText, extraText) => {
  const text = typeof extraText === 'string' ? extraText.trim() : '';
  if (!text) return baseText;
  const current = typeof baseText === 'string' ? baseText : '';
  if (current.includes(text)) return current;
  return current ? `${current}\n\n${text}` : text;
};

export const appendStreamingText = (currentText, nextText) => `${currentText || ''}${nextText || ''}`;
