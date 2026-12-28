import React from 'react';
import { Loader2, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { formatHistoryTime } from '@/lib/dashboardChat';
import { cn } from '@/lib/utils';

const stateClass = 'flex items-center justify-center gap-2 px-3 py-6 text-center text-small text-muted-foreground';

/** Recent conversations. `history` is useConversationHistory(), `chat` is useDashboardChat(). */
const HistoryPanel = ({ history, chat }) => {
  const {
    historyItems, historyLoading, historyLoadingMore, historyError,
    loadHistoryPage, handleNewConversation, handleSelectConversation, handleHistoryScroll,
  } = history;
  const { conversationId, historySelectionLoadingId, composerDisabled } = chat;

  return (
    <div
      role="dialog"
      aria-label="Conversation history"
      className="absolute right-0 top-full z-50 mt-2 w-[min(340px,calc(100vw-24px))] overflow-hidden rounded-card border border-border bg-popover text-popover-foreground shadow-appCard"
    >
      <div className="flex items-center justify-between gap-3 border-b border-border py-2 pl-3.5 pr-2">
        <div className="text-control font-medium">Recent conversations</div>
        <Button type="button" size="sm" variant="ghost" className="max-md:h-10" onClick={handleNewConversation} disabled={composerDisabled}>
          <Plus aria-hidden="true" className="mr-1 h-3.5 w-3.5" />
          New
        </Button>
      </div>

      {/* Lower than one page of rows, so there is always something to scroll: scrolling loads the next page. */}
      <div className="flex max-h-[280px] flex-col gap-0.5 overflow-y-auto p-1.5" onScroll={handleHistoryScroll}>
        {historyLoading ? (
          <div className={stateClass}>
            <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
            Loading history...
          </div>
        ) : historyError ? (
          <div className={cn(stateClass, 'flex-col break-words text-destructive')}>
            {historyError}
            <Button type="button" size="sm" variant="outline" className="text-foreground max-md:h-10" onClick={() => loadHistoryPage(1, { force: true })}>
              Retry
            </Button>
          </div>
        ) : historyItems.length === 0 ? (
          <div className={stateClass}>No conversations yet. Start a new one.</div>
        ) : (
          historyItems.map((entry) => {
            const entryConversationId = String(entry?.conversationId || entry?.id || '').trim();
            const isActive = Boolean(conversationId) && conversationId === entryConversationId;
            const isSelecting = historySelectionLoadingId === entryConversationId;
            return (
              <button
                key={entry.id}
                type="button"
                aria-current={isActive || undefined}
                className={cn(
                  'w-full shrink-0 rounded-control px-2.5 py-2 text-left transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50',
                  isActive && 'bg-selected hover:bg-selected',
                )}
                disabled={composerDisabled}
                onClick={() => handleSelectConversation(entry)}
              >
                <div className="truncate text-control font-medium">{entry.title || 'Untitled conversation'}</div>
                {entry.preview ? <div className="truncate text-small text-muted-foreground">{entry.preview}</div> : null}
                <div className="mt-0.5 text-tiny text-muted-foreground">
                  {isSelecting ? (
                    <span className="inline-flex items-center gap-1.5">
                      <Loader2 aria-hidden="true" className="h-3 w-3 animate-spin" />
                      Loading...
                    </span>
                  ) : (entry.updatedAt ? formatHistoryTime(entry.updatedAt) : 'Recently updated')}
                </div>
              </button>
            );
          })
        )}

        {historyLoadingMore ? (
          <div className={cn(stateClass, 'py-2')}>
            <Loader2 aria-hidden="true" className="h-3.5 w-3.5 animate-spin" />
            Loading more...
          </div>
        ) : null}
      </div>
    </div>
  );
};

export default HistoryPanel;
