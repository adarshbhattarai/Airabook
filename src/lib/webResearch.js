import { streamAirabookAI } from '@/lib/aiStream';
import { extractConversationId } from '@/lib/chatUiEvents';

export const WEB_RESEARCH_ENABLED = import.meta.env.MODE === 'localemulator'
  || import.meta.env.VITE_RESEARCH_ENABLED === 'true';
export const WEB_RESEARCH_QUERY_LIMIT = 1000;

export async function streamWebResearch(query, conversationId) {
  let result;
  try {
    await streamAirabookAI({
      researchQuery: query,
      conversationId,
      onDone: (data) => {
        const research = data?.research;
        result ??= typeof research?.answer === 'string' && research.answer.trim()
          ? { research, conversationId: extractConversationId(data) }
          : { content: data?.text || data?.content || 'Online research failed. Try again.' };
      },
      onError: (data) => {
        result ??= { content: data?.content || 'Online research failed. Try again.' };
      },
    });
    return result ?? { content: 'The research stream ended early. Try again.' };
  } catch {
    return result ?? { content: 'Could not connect to online research. Try again.' };
  }
}
