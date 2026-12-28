import React from 'react';
import { BookText, Globe2, History, Loader2, Send, Sparkles, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import CollectionPicker from '@/components/dashboard/CollectionPicker';
import FileUploadControl from '@/components/files/FileUploadControl';
import { cn } from '@/lib/utils';
import { WEB_RESEARCH_ENABLED } from '@/lib/webResearch';

const quietButton = 'gap-1.5 px-2.5 max-sm:px-2 text-muted-foreground hover:text-foreground max-md:h-10';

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

      <div className="flex items-end justify-between gap-2 px-2 pb-2 pt-1">
        <div className="flex min-w-0 flex-wrap items-center gap-0.5 max-sm:gap-0">
          <FileUploadControl
            key={fileUploadKey}
            accountId={uploadAccountId}
            scope="conversation"
            onChange={setDraftFiles}
            compact
            buttonClassName="text-muted-foreground hover:text-foreground max-md:h-10 max-md:w-10"
            disabled={composerDisabled}
          />
          {isChatStarted && (
            <Button type="button" variant="ghost" className={quietButton} onClick={onSurprise} disabled={composerDisabled}>
              <Sparkles aria-hidden="true" className="h-4 w-4" />
              <span className="max-sm:sr-only">Surprise me</span>
            </Button>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button" variant="ghost" className={quietButton} disabled={composerDisabled || books.length === 0}>
                <BookText aria-hidden="true" className="h-4 w-4" />
                <span className="max-sm:sr-only">Add Context</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="max-h-64 w-56 overflow-y-auto">
              {books.map((book) => (
                <DropdownMenuItem key={book.bookId} onClick={() => setSelectedBook(book)} className="cursor-pointer">
                  <BookText aria-hidden="true" className="mr-2 h-4 w-4 shrink-0" />
                  {book.title}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          {knowledgeAccountId && <CollectionPicker knowledge={knowledge} disabled={composerDisabled} />}
          {WEB_RESEARCH_ENABLED && (
            <Button
              type="button"
              variant="ghost"
              aria-pressed={researchMode}
              title="Use Send to search Google with your message"
              disabled={composerDisabled}
              onClick={() => setResearchMode((active) => !active)}
              className={cn(quietButton, 'aria-pressed:bg-selected aria-pressed:text-foreground aria-pressed:ring-1 aria-pressed:ring-inset aria-pressed:ring-primary')}
            >
              <Globe2 aria-hidden="true" className="h-4 w-4" />
              <span className={cn(isChatStarted && !researchMode && 'max-sm:sr-only')}>Research online</span>
            </Button>
          )}
        </div>

        <Button type="submit" variant="appPrimary" disabled={!canSend} className="shrink-0 gap-1.5 max-md:h-10 max-sm:px-3">
          {isSubmitting ? (
            <>
              <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
              Thinking...
            </>
          ) : (
            <>
              Send
              <Send aria-hidden="true" className="h-3.5 w-3.5" />
            </>
          )}
        </Button>
      </div>
    </form>
  );
};

export default Composer;
