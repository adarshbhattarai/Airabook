import React from 'react';
import { FileText, Globe2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import MessageContent from '@/components/chat/MessageContent';
import ResearchResult from '@/components/chat/ResearchResult';
import WorkingLine from '@/components/chat/WorkingLine';
import StreamUiCards from '@/components/chat/StreamUiCards';
import { cn } from '@/lib/utils';

const AiraMark = () => (
  <span aria-hidden="true" className="mt-px flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] bg-brand">
    <img src="/brand/airabook-mark.svg" alt="" className="sidebar-brand-logo h-[15px] w-[15px] object-contain" />
  </span>
);

/** One message of the dashboard chat, with its files, sources, next steps and cards. */
const ChatMessage = ({ msg, disabled, onAction, onCardAction, onDecision }) => {
  const fromUser = msg.role === 'user';
  // Only the first of these is the main button.
  const mainAction = msg.actions?.find((action) => action.id === 'generate_chapter' || action.id === 'create_book');

  return (
    <div className={cn('flex gap-3', fromUser && 'justify-end')}>
      {!fromUser && <AiraMark />}
      <div
        className={cn(
          'min-w-0 break-words text-[16px] leading-[1.65] text-foreground',
          fromUser ? 'max-w-[82%] rounded-dialog bg-accent px-4 py-2.5' : 'flex-1',
        )}
      >
        {msg.isResearch && fromUser && (
          <div className="mb-0.5 flex items-center gap-1.5 text-small font-medium text-muted-foreground">
            <Globe2 aria-hidden="true" className="h-3.5 w-3.5" />
            Online research
          </div>
        )}
        {msg.isResearch && msg.role === 'model' ? (
          msg.research ? <ResearchResult result={msg.research} /> : (
            msg.isStreaming ? <WorkingLine status="Searching the web…" /> : <p role="status">{msg.content}</p>
          )
        ) : (
          <MessageContent
            content={msg.content}
            streamingContent={msg.streamingContent}
            isStreaming={msg.isStreaming}
            formatted={!fromUser}
          />
        )}
        {msg.attachments?.length > 0 && (
          <>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {msg.attachments.map((file) => (
                <span key={file.id} className="inline-flex min-w-0 items-center gap-1.5 rounded-control border border-border bg-background px-2 py-1 text-small">
                  <FileText aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                  <span className="truncate">{file.name || file.fileName}</span>
                </span>
              ))}
            </div>
            <p className="mt-1.5 text-small text-muted-foreground">Saved for future processing. Aira has not read these files.</p>
          </>
        )}
        {msg.sources && msg.sources.length > 0 && (
          <div className="mt-3 border-t border-border pt-3 text-small text-muted-foreground">
            <p className="mb-1 font-medium">Sources:</p>
            <div className="space-y-0.5">
              {msg.sources.map((source, i) => (
                <p key={i}>{source.shortNote}</p>
              ))}
            </div>
          </div>
        )}
        {msg.actions && msg.actions.length > 0 && (
          <div className="mt-4 rounded-card border border-border bg-card p-4 text-card-foreground">
            <p className="text-control font-medium">{msg.actionPrompt || 'Next step'}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {msg.actions.map((action) => (
                <Button
                  key={action.id}
                  type="button"
                  variant={action === mainAction ? 'appPrimary' : 'outline'}
                  className="max-md:h-10"
                  onClick={() => onAction(msg.id, action)}
                  disabled={disabled}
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
            onAction={(card, action) => onCardAction(msg.id, card, action)}
            onDecision={(card, option, index) => onDecision(msg.id, card, option, index)}
          />
        )}
      </div>
    </div>
  );
};

export default ChatMessage;
