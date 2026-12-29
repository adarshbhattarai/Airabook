import React from 'react';
import { History, PenSquare } from 'lucide-react';
import DashboardModeSwitch from '@/components/dashboard/DashboardModeSwitch';
import HistoryPanel from '@/components/dashboard/HistoryPanel';
import { Button } from '@/components/ui/button';
import HeaderActions from '@/layouts/frame/HeaderActions';
import { cn } from '@/lib/utils';

/** Chat/Talk, New conversation and the history, shown in the header. */
const DashboardHeaderActions = ({ history, chat, mode, onModeChange, lockedModes }) => {
  const { isHistoryOpen, historyPanelRef, toggleHistoryMenu, handleNewConversation } = history;
  const nothingToLeave = !chat.isChatStarted && !chat.conversationId;

  return (
    <HeaderActions>
      <div ref={historyPanelRef} className="relative flex items-center gap-1">
        <DashboardModeSwitch mode={mode} onModeChange={onModeChange} lockedModes={lockedModes} />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="ml-1 max-md:h-10 max-md:w-10"
          onClick={handleNewConversation}
          disabled={chat.composerDisabled || nothingToLeave}
          title="New conversation"
          aria-label="New conversation"
        >
          <PenSquare aria-hidden="true" className="h-4 w-4" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className={cn('max-md:h-10 max-md:w-10', isHistoryOpen && 'bg-selected')}
          onClick={toggleHistoryMenu}
          title="Conversation history"
          aria-expanded={isHistoryOpen}
          aria-label="Conversation history"
        >
          <History aria-hidden="true" className="h-4 w-4" />
        </Button>
        {isHistoryOpen && <HistoryPanel history={history} chat={chat} />}
      </div>
    </HeaderActions>
  );
};

export default DashboardHeaderActions;
