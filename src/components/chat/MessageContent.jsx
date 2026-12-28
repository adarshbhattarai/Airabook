import React, { useEffect, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { AnswerLink, AnswerTable, answerPlugins } from '@/components/chat/answerMarkdown';
import WorkingLine, { WorkingAnnouncement, WorkingWord } from '@/components/chat/WorkingLine';
import { cn } from '@/lib/utils';

// A picture is never loaded by itself: it shows as a link.
const answerParts = {
  a: AnswerLink,
  table: AnswerTable,
  img: ({ src, alt }) => <AnswerLink href={src}>{alt || src}</AnswerLink>,
};

/** The text of a chat message. `formatted` draws an answer's headings, lists, links and code. */
const MessageContent = ({
  content = '',
  streamingContent = '',
  isStreaming = false,
  formatted = false,
  contentClassName = '',
  streamingClassName = '',
}) => {
  const hasStreamingContent = typeof streamingContent === 'string' && streamingContent.trim().length > 0;
  const hasContent = typeof content === 'string' && content.trim().length > 0;
  const [isThinkingOpen, setIsThinkingOpen] = useState(Boolean(isStreaming && hasStreamingContent));

  useEffect(() => {
    if (isStreaming && hasStreamingContent) {
      setIsThinkingOpen(true);
    }
  }, [hasStreamingContent, isStreaming]);

  useEffect(() => {
    if (!isStreaming && hasStreamingContent) {
      setIsThinkingOpen(false);
    }
  }, [hasStreamingContent, isStreaming]);

  return (
    <div className="space-y-2">
      {hasStreamingContent ? (
        <div>
          <button
            type="button"
            aria-expanded={isThinkingOpen}
            data-testid="chat-thinking-toggle"
            className="-mx-1 flex min-h-6 items-center gap-1.5 rounded-control px-1 text-left text-control leading-6 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-md:-my-2 max-md:py-2"
            onClick={() => setIsThinkingOpen((current) => !current)}
          >
            <ChevronRight aria-hidden="true" className={cn('h-3.5 w-3.5 shrink-0 transition-transform motion-reduce:transition-none', isThinkingOpen && 'rotate-90')} />
            {isStreaming ? <><span className="sr-only">Thinking</span><WorkingWord /></> : <span>Thinking</span>}
          </button>
          {isStreaming && <WorkingAnnouncement />}
          {isThinkingOpen ? (
            <div
              data-testid="chat-thinking-text"
              className={cn(
                'mb-1 mt-1.5 whitespace-pre-wrap break-words border-l border-border pl-3 text-small leading-6 text-muted-foreground [overflow-wrap:anywhere]',
                streamingClassName,
              )}
            >
              {streamingContent}
            </div>
          ) : null}
        </div>
      ) : null}

      {hasContent && formatted ? (
        <div className={cn('book-assistant-answer chat-answer break-words [overflow-wrap:anywhere]', contentClassName)}>
          <ReactMarkdown remarkPlugins={answerPlugins} components={answerParts}>{content}</ReactMarkdown>
        </div>
      ) : null}

      {hasContent && !formatted ? (
        <div className={cn(
          'whitespace-pre-wrap break-words [overflow-wrap:anywhere]',
          contentClassName,
        )}
        >
          {content}
        </div>
      ) : null}

      {!hasContent && isStreaming && !hasStreamingContent ? <WorkingLine /> : null}
    </div>
  );
};

export default MessageContent;
