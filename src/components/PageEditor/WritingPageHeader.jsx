import React, { useRef, useState } from 'react';
import { Clapperboard, Link2, Loader2, MoreHorizontal, Plus, Ruler, Sparkles, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, dialogCardClass } from '@/components/ui/dialog';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuPortal, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator,
  DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useToast } from '@/components/ui/use-toast';
import { WRITING_GUIDE_TARGETS } from '@/hooks/useWritingPreferences';
import PageClipMenu from '@/components/PageEditor/PageClipMenu';

export default function WritingPageHeader({
  page, chapterId, chapterTitle, pageIndex, totalPages, stats, hasDraft, readOnly,
  isSaving, onSave, onNewPage, onDelete, canCreateVideo, creatingVideoJob, onCreateVideo,
  clipPreviewUrl, clipStatus, clipJobStatus,
  aiBusy, aiStyle, onAiStyleChange, onRewrite, lengthGuideTarget, onLengthGuideTargetChange,
  onPageNameChange,
}) {
  const [aiToolsOpen, setAiToolsOpen] = useState(false);
  const moreTrigger = useRef(null);
  // Items such as Generate Clip open a dialog. The menu can finish closing after that dialog has taken focus, and
  // returning focus to the trigger then would pull it out of the dialog (the next Enter reopens this menu).
  const keepFocusInOpenedDialog = (event) => {
    const dialogs = document.querySelectorAll('[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]');
    if (Array.from(dialogs).some((dialog) => !dialog.contains(moreTrigger.current))) event.preventDefault();
  };
  const { toast } = useToast();
  const isNewPage = page.id.startsWith('temp_');
  const isDraft = isNewPage || hasDraft;
  const overGuide = lengthGuideTarget > 0 && stats.words > lengthGuideTarget;
  const copyPageLink = async () => {
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('chapter', chapterId);
      url.searchParams.set('page', page.id);
      await navigator.clipboard.writeText(url.toString());
      toast({ title: 'Page link copied', description: 'People with access to this book can open the page.' });
    } catch (_) {
      toast({ title: 'Could not copy link', description: 'Copy the page address from your browser.', variant: 'destructive' });
    }
  };

  return (
    <>
      <div className="writing-page-toolbar" role="toolbar" aria-label={`Page ${pageIndex + 1} actions`}>
        <div className="writing-page-context">
          <span className="sr-only">{chapterTitle || 'Notes'}</span>
          <span className="shrink-0">Page {pageIndex + 1} of {totalPages}</span>
          <PageClipMenu
            pageNumber={pageIndex + 1}
            previewUrl={clipPreviewUrl}
            status={isNewPage ? 'success' : clipStatus}
            jobStatus={clipJobStatus}
            canGenerate={!readOnly && canCreateVideo}
            generateDisabled={creatingVideoJob || isSaving || isNewPage}
            onGenerate={onCreateVideo}
          />
        </div>
        <div className="writing-page-actions">
          {!readOnly && (
            <>
              <span className="writing-save-status" role="status" data-testid="writing-save-status">
                {isSaving ? <Loader2 aria-hidden="true" className="h-3 w-3 animate-spin" /> : <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${isDraft ? 'bg-warning' : 'bg-success'}`} />}
                {isSaving ? 'Saving…' : isDraft ? 'Unsaved' : 'Saved'}
              </span>
              {onNewPage && (
                <Button variant="ghost" size="sm" className="writing-toolbar-btn writing-icon-action" aria-label="New page" title="New page" onClick={onNewPage} disabled={isSaving || creatingVideoJob}>
                  <Plus className="mr-1 h-4 w-4" /><span className="writing-action-label">New page</span>
                </Button>
              )}
              <Button variant={isDraft || isSaving ? 'appPrimary' : 'ghost'} size="sm" className="editor-save-btn writing-toolbar-btn min-w-[60px]" onClick={onSave} disabled={isSaving}>
                {isSaving ? 'Saving…' : 'Save'}
              </Button>
            </>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button ref={moreTrigger} variant="ghost" size="sm" className="writing-toolbar-btn w-control-sm px-0" aria-label="More page options" title="More page options">
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="writing-page-menu w-56" onCloseAutoFocus={keepFocusInOpenedDialog}>
              <DropdownMenuLabel>This page</DropdownMenuLabel>
              <DropdownMenuItem onSelect={copyPageLink} disabled={isNewPage}>
                <Link2 className="mr-2 h-4 w-4" />Copy page link
              </DropdownMenuItem>
              {!readOnly && (
                <>
                  <DropdownMenuItem onSelect={() => setAiToolsOpen(true)} disabled={aiBusy}>
                    <Sparkles className="mr-2 h-4 w-4" />Rewrite page
                  </DropdownMenuItem>
                  <DropdownMenuSub>
                    <DropdownMenuSubTrigger><Ruler className="mr-2 h-4 w-4" />Length guide</DropdownMenuSubTrigger>
                    <DropdownMenuPortal>
                      <DropdownMenuSubContent className="writing-page-menu">
                        <DropdownMenuLabel className="text-xs text-muted-foreground">Suggested length · optional</DropdownMenuLabel>
                        <DropdownMenuRadioGroup value={String(lengthGuideTarget)} onValueChange={onLengthGuideTargetChange}>
                          {WRITING_GUIDE_TARGETS.map((target) => (
                            <DropdownMenuRadioItem key={target} value={String(target)}>
                              {target ? `${target.toLocaleString()} words` : 'Off'}
                            </DropdownMenuRadioItem>
                          ))}
                        </DropdownMenuRadioGroup>
                      </DropdownMenuSubContent>
                    </DropdownMenuPortal>
                  </DropdownMenuSub>
                  {canCreateVideo && (
                    <DropdownMenuItem data-testid="book-detail-create-video" onSelect={onCreateVideo} disabled={creatingVideoJob || isSaving}>
                      {creatingVideoJob ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Clapperboard className="mr-2 h-4 w-4" />}Generate Clip
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem className="text-destructive focus:bg-destructive/10 focus:text-destructive" onSelect={onDelete} disabled={isSaving}>
                    <Trash2 className="mr-2 h-4 w-4" />Delete page
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <div className="writing-page-heading">
        {readOnly ? (
          <h2>{page.pageName || 'Untitled page'}</h2>
        ) : (
          <input
            className="writing-page-title-input"
            type="text"
            aria-label="Page name"
            placeholder="Untitled page"
            value={page.pageName || ''}
            maxLength={120}
            onChange={(event) => onPageNameChange?.(event.target.value)}
          />
        )}
        <div className="writing-page-metadata" data-testid="writing-page-stats">
          <span>{stats.words.toLocaleString()} {stats.words === 1 ? 'word' : 'words'}</span>
          {stats.readingMinutes > 0 && <span>{stats.readingMinutes} min read</span>}
          {!readOnly && lengthGuideTarget > 0 && <span>{lengthGuideTarget.toLocaleString()} words suggested</span>}
        </div>
        {!readOnly && overGuide && (
          <p className="writing-length-hint" data-testid="writing-length-hint">Long entry — keep writing, or start a new page when the topic changes.</p>
        )}
      </div>

      <Dialog open={aiToolsOpen} onOpenChange={setAiToolsOpen}>
        <DialogContent className={`${dialogCardClass} max-w-lg`}>
          <DialogHeader className="mb-4">
            <DialogTitle>Refine your writing</DialogTitle>
            <DialogDescription>Choose an instruction for this page. You can review the rewrite before applying it.</DialogDescription>
          </DialogHeader>
          <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); setAiToolsOpen(false); onRewrite(aiStyle); }}>
            <div className="flex flex-wrap gap-2">
              {['Improve clarity', 'Make it concise', 'Fix grammar', 'Expand this'].map((style) => (
                <Button key={style} type="button" variant={aiStyle === style ? 'secondary' : 'outline'} size="sm" aria-pressed={aiStyle === style} onClick={() => onAiStyleChange(style)}>{style}</Button>
              ))}
            </div>
            <label className="block space-y-1.5 text-control font-medium">
              <span>Writing instruction</span>
              <Input value={aiStyle} onChange={(event) => onAiStyleChange(event.target.value)} placeholder="How would you like to improve this page?" />
            </label>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setAiToolsOpen(false)}>Cancel</Button>
              <Button type="submit" variant="appPrimary" disabled={aiBusy || !aiStyle.trim()}><Sparkles className="mr-2 h-4 w-4" />Rewrite</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
