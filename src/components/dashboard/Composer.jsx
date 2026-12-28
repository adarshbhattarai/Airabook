import React, { useState } from 'react';
import { BookText, Globe2, History, Loader2, Send, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AddMenuBooks, AddMenuItems } from '@/components/dashboard/AddMenuItems';
import CollectionPicker from '@/components/dashboard/CollectionPicker';
import { composerButton, composerLabel } from '@/components/dashboard/composerButton';
import FileUploadControl from '@/components/files/FileUploadControl';
import { cn } from '@/lib/utils';
import { WEB_RESEARCH_ENABLED } from '@/lib/webResearch';

const ComposerChip = ({ icon: Icon, label, onRemove, disabled, children }) => (
  <span className="inline-flex max-w-full items-center gap-1.5 rounded-control bg-accent py-0.5 pl-2.5 pr-0.5 text-small text-foreground">
    <Icon aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
    <span className="max-w-[280px] truncate font-medium">{children}</span>
    <button
      type="button"
      onClick={onRemove}
      disabled={disabled}
      title={label}
      aria-label={label}
      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] text-muted-foreground transition-colors hover:bg-selected hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 max-md:h-10 max-md:w-10"
    >
      <X aria-hidden="true" className="h-3.5 w-3.5" />
    </button>
  </span>
);

/** The message box with its context, files and research. `chat` is useDashboardChat(). */
const Composer = ({ chat, books, knowledge, uploadAccountId, onSubmit, onSurprise, onNewConversation }) => {
  const {
    prompt, setPrompt, researchMode, setResearchMode, setDraftFiles, fileUploadKey, isChatStarted, isSubmitting,
    selectedBook, setSelectedBook, conversationId, activeConversationMeta, composerDisabled,
  } = chat;
  const { knowledgeAccountId } = knowledge;
  const [fileSlot, setFileSlot] = useState(null);
  // What the "+" menu shows: '' its own list, 'books' the books, 'back' its own list after the books.
  const [addView, setAddView] = useState('');

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      onSubmit(e);
    }
  };

  const canSend = Boolean(prompt.trim()) && !composerDisabled;

  return (
    <form
      onSubmit={onSubmit}
      className="flex w-full flex-col rounded-dialog border border-input bg-background shadow-sm transition-colors focus-within:border-primary"
    >
      {(selectedBook || conversationId) && (
        <div className="flex flex-wrap gap-1.5 px-3 pt-3">
          {selectedBook && (
            <ComposerChip icon={BookText} label="Remove context" onRemove={() => setSelectedBook(null)}>
              {selectedBook.title}
            </ComposerChip>
          )}
          {conversationId && (
            <ComposerChip icon={History} label="Start new conversation" onRemove={onNewConversation} disabled={composerDisabled}>
              {activeConversationMeta?.title || 'Continuing selected conversation'}
            </ComposerChip>
          )}
        </div>
      )}

      <div ref={setFileSlot} className="px-3 pt-3 empty:hidden" />

      <textarea
        value={prompt}
        onChange={(e) => setPrompt(e.target.value)}
        onKeyDown={handleKeyDown}
        aria-label="Message Aira"
        placeholder={isChatStarted ? "Reply to Airabook..." : "e.g. A children's book about a brave little toaster who travels to Mars..."}
        className={cn(
          'w-full resize-none bg-transparent px-4 pb-1.5 pt-3.5 text-[18px] leading-6 text-foreground placeholder:text-muted-foreground focus:outline-none',
          isChatStarted ? 'min-h-[50px] max-h-[120px]' : 'min-h-[104px]',
        )}
        disabled={composerDisabled}
        autoFocus
      />

      <div className="flex items-center justify-between gap-2 px-2 pb-2 pt-1">
        <div className="flex min-w-0 items-center gap-0.5">
          <FileUploadControl
            key={fileUploadKey}
            accountId={uploadAccountId}
            scope="conversation"
            onChange={setDraftFiles}
            compact
            label="Add to message"
            buttonClassName="shrink-0 text-muted-foreground hover:text-foreground max-md:h-10 max-md:w-10"
            disabled={composerDisabled}
            itemsTarget={fileSlot}
            onMenuOpenChange={() => setAddView('')}
            menuItems={(
              <AddMenuItems
                focusContext={addView === 'back'}
                hasBooks={books.length > 0}
                onShowBooks={() => setAddView('books')}
                onSurprise={isChatStarted ? onSurprise : null}
              />
            )}
            menuPanel={addView === 'books' && (
              <AddMenuBooks books={books} onBack={() => setAddView('back')} onPick={setSelectedBook} />
            )}
          />
          {knowledgeAccountId && <CollectionPicker knowledge={knowledge} disabled={composerDisabled} />}
          {WEB_RESEARCH_ENABLED && (
            <Button
              type="button"
              variant="ghost"
              aria-pressed={researchMode}
              title="Research online: use Send to search Google with your message"
              disabled={composerDisabled}
              onClick={() => setResearchMode((active) => !active)}
              className={cn(composerButton, 'shrink-0')}
            >
              <Globe2 aria-hidden="true" className="h-4 w-4 shrink-0" />
              <span className={composerLabel}>Research online</span>
            </Button>
          )}
        </div>

        {/* While working, the hidden label keeps the button its size. */}
        <Button type="submit" variant="appPrimary" disabled={!canSend} className="relative shrink-0 max-md:h-10 max-sm:px-3">
          <span className={cn('inline-flex items-center gap-1.5', isSubmitting && 'invisible')}>
            Send
            <Send aria-hidden="true" className="h-3.5 w-3.5" />
          </span>
          {isSubmitting && (
            <span className="absolute inset-0 flex items-center justify-center">
              <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
              <span className="sr-only">Thinking...</span>
            </span>
          )}
        </Button>
      </div>
    </form>
  );
};

export default Composer;
