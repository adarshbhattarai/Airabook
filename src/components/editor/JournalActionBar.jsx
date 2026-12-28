import React from 'react';
import { Clapperboard, Loader2, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';

/** The save state and Save button at the top of a baby journal page. */
export function JournalSaveBar({ pageIndex, totalPages, limits, unsaved, isSaving, onSave }) {
  return (
    <div className="writing-page-toolbar" role="toolbar" aria-label={`Page ${pageIndex + 1} actions`}>
      <div className="writing-page-context">
        <span className="shrink-0">Page {pageIndex + 1} of {totalPages}</span>
      </div>
      <div className="writing-page-actions template-save-pill">
        {limits.hasOverLimit && (
          <span role="alert" className="px-2 text-tiny font-medium text-destructive">Character limit exceeded for {limits.overLimitFields.join(' and ')}.</span>
        )}
        <span className="writing-save-status" role="status" data-testid="journal-save-status">
          {isSaving ? <Loader2 aria-hidden="true" className="h-3 w-3 animate-spin" /> : <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${unsaved ? 'bg-warning' : 'bg-success'}`} />}
          {isSaving ? 'Saving…' : unsaved ? 'Unsaved' : 'Saved'}
        </span>
        <Button variant={unsaved || isSaving ? 'appPrimary' : 'ghost'} size="sm" className="writing-toolbar-btn journal-control min-w-[60px]" onClick={onSave} disabled={isSaving || limits.hasOverLimit}>
          {isSaving ? 'Saving...' : 'Save'}
        </Button>
      </div>
    </div>
  );
}

/** What can be done with a finished baby journal page, under the writing. */
export default function JournalActionBar({ limits, isSaving, canCreateVideo, creatingVideoJob, onCreateVideo, onNewPage }) {
  const disabled = isSaving || creatingVideoJob || limits.hasOverLimit;
  if (!canCreateVideo && !onNewPage) return null;
  return (
    <div className="journal-actions">
      {canCreateVideo && (
        <Button variant="ghost" size="sm" className="journal-control" data-testid="book-detail-create-video" onClick={onCreateVideo} disabled={disabled}>
          {creatingVideoJob ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Clapperboard className="mr-1.5 h-4 w-4" />}
          Generate Clip
        </Button>
      )}
      {onNewPage && (
        <Button variant="ghost" size="sm" className="journal-control" onClick={onNewPage} disabled={disabled}>
          <Plus className="mr-1.5 h-4 w-4" />
          New Page
        </Button>
      )}
    </div>
  );
}
