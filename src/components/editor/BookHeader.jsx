import React from 'react';
import { ArrowLeft, Edit, Eye, Globe, PanelLeftOpen, Users } from 'lucide-react';
import VoiceAssistantButton from '@/components/VoiceAssistantButton';
import BookSourceChip from '@/components/files/BookSourceChip';
import BookMovieButton from '@/components/movies/BookMovieButton';
import { Button } from '@/components/ui/button';

export default function BookHeader({
  book,
  bookId,
  chapterId,
  chapterTitle,
  pageId,
  isOwner,
  canEdit,
  readOnlyRoute,
  isPublished,
  canOpenCoAuthorModal,
  canInviteCoAuthors,
  slotLimit,
  slotsFull,
  actionsDisabled,
  sidebarOpen,
  onOpenSidebar,
  onNavigate,
  onEdit,
  onPublish,
  onOpenCoAuthors,
}) {
  const editing = !readOnlyRoute && canEdit;

  return (
    <div className="z-10 flex min-h-bar shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-border bg-background px-3 py-1.5 max-sm:px-2">
      <div className="flex min-w-0 flex-[1_1_180px] items-center gap-1">
        {!sidebarOpen && (
          <>
            <Button variant="ghost" size="icon" className="shrink-0" onClick={onOpenSidebar} title="Show chapters" aria-label="Show chapters">
              <PanelLeftOpen aria-hidden="true" className="h-4 w-4" />
            </Button>
            <Button variant="ghost" size="icon" className="shrink-0" onClick={() => onNavigate('/books')} title="Your books" aria-label="Your books">
              <ArrowLeft aria-hidden="true" className="h-4 w-4" />
            </Button>
          </>
        )}
        <nav aria-label="Where you are" className="flex min-w-0 items-center gap-1.5 px-1 text-small text-muted-foreground">
          <span className="truncate" title={book?.babyName}>{book?.babyName}</span>
          {chapterTitle && (
            <>
              <span aria-hidden="true">/</span>
              <span className="truncate text-foreground" title={chapterTitle}>{chapterTitle}</span>
            </>
          )}
        </nav>
        <BookSourceChip book={book} />
      </div>

      <div className="ml-auto flex flex-wrap items-center gap-1 max-sm:gap-0 sm:shrink-0">
        <BookMovieButton bookId={bookId} bookTitle={book?.babyName} beforeNavigate={editing ? onNavigate : undefined} canCreate={canEdit} className="sm:mr-1" />
        {canEdit && <VoiceAssistantButton bookId={bookId} chapterId={chapterId} pageId={pageId} />}
        {editing && canOpenCoAuthorModal && (
          <Button
            variant="ghost"
            size="icon"
            onClick={onOpenCoAuthors}
            disabled={actionsDisabled}
            aria-label="Co-Authors"
            title={!canInviteCoAuthors
              ? 'You do not have permission to add co-authors.'
              : (slotsFull
                ? `Co-author limit reached (${slotLimit} total slots).`
                : 'Co-Authors')}
          >
            <Users aria-hidden="true" className="h-4 w-4" />
          </Button>
        )}
        {editing && (
          <Button variant="ghost" size="icon" onClick={() => onNavigate(`/book/${bookId}/view`)} title="Preview" aria-label="Preview">
            <Eye aria-hidden="true" className="h-4 w-4" />
          </Button>
        )}
        {editing && canOpenCoAuthorModal && isOwner && (
          <Button variant="outline" size="sm" onClick={onPublish} data-testid="book-publish-button" className="gap-1.5 max-sm:gap-1 max-sm:px-1.5 sm:ml-1">
            <Globe aria-hidden="true" className="h-3.5 w-3.5" />
            {isPublished ? 'Published' : 'Publish'}
          </Button>
        )}
        {readOnlyRoute && canEdit && (
          <Button variant="outline" size="sm" onClick={onEdit} className="ml-1 gap-1.5">
            <Edit aria-hidden="true" className="h-3.5 w-3.5" />
            Edit
          </Button>
        )}
      </div>
    </div>
  );
}
