import React, { useRef } from 'react';
import { Loader2, MoreHorizontal, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, dialogCardClass } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';

// asMenu: show delete as the red last item of a "⋯" menu instead of a standalone button.
export function KnowledgeCollectionDeletionAction({ collection, check, tracked, canManage, onDelete, asMenu = false }) {
  const menuTrigger = useRef(null);
  const job = check?.data;
  const failed = job?.status === 'FAILED';
  if (job || tracked || check?.isError) {
    return <div className="flex flex-wrap items-center gap-2">
      {failed ? <>
        <p role="status" className="text-control text-destructive">Deletion failed. Some files may already be gone.</p>
        {canManage && <Button type="button" variant="outline" size="sm"
          aria-label={`Retry deletion of ${collection.name}`}
          onClick={(event) => onDelete(collection, event.currentTarget, true)}>Retry deletion</Button>}
      </> : (job || tracked) && <Badge variant="warning" role="status">
        {job ? <>Deleting…{job.totalItems > 0 && ` ${job.deletedItems} of ${job.totalItems} files deleted`}</> : 'Checking deletion status…'}
      </Badge>}
      {check?.isError && <>
        <p role="alert" className="text-control text-destructive">Unable to check deletion status.</p>
        <Button type="button" variant="outline" size="sm" disabled={check.isFetching} onClick={() => void check.refetch()}>Retry status</Button>
      </>}
    </div>;
  }
  if (!canManage) return null;
  if (asMenu) return <DropdownMenu>
    <DropdownMenuTrigger asChild>
      <Button ref={menuTrigger} type="button" variant="outline" size="sm" className="w-10 px-0"
        aria-label={`More actions for ${collection.name}`} title="More actions">
        <MoreHorizontal aria-hidden="true" className="h-4 w-4" />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="w-52">
      <DropdownMenuItem className="text-destructive focus:text-destructive"
        onSelect={() => onDelete(collection, menuTrigger.current, false)}>
        <Trash2 aria-hidden="true" className="mr-2 h-4 w-4" />Delete collection
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>;
  return <Button type="button" variant="ghost" size="sm" className="gap-1.5 text-destructive hover:text-destructive"
    aria-label={`Delete collection ${collection.name}`}
    onClick={(event) => onDelete(collection, event.currentTarget, false)}>
    <Trash2 aria-hidden="true" className="h-4 w-4" />Delete collection
  </Button>;
}

export function KnowledgeCollectionDeleteDialog({ target, submitting, error, onCancel, onConfirm, onCloseAutoFocus }) {
  const cancel = useRef(null);
  return <Dialog open={!!target} onOpenChange={(open) => { if (!open && !submitting) onCancel(); }}>
    <DialogContent className={`${dialogCardClass} max-w-lg`}
      onOpenAutoFocus={(event) => { event.preventDefault(); cancel.current?.focus(); }} onCloseAutoFocus={onCloseAutoFocus}>
      <DialogHeader className="!text-left">
        <DialogTitle>{target?.retry ? 'Retry collection deletion?' : 'Delete this collection permanently?'}</DialogTitle>
        <DialogDescription className="break-words">
          Delete “{target?.collection.name}”? All files in this collection will be permanently deleted, including files uploaded by other members. This cannot be undone.
        </DialogDescription>
      </DialogHeader>
      {error && <p role="alert" className="mt-3 text-control text-destructive">{error}</p>}
      <DialogFooter className="mt-5 gap-2">
        <Button ref={cancel} type="button" variant="outline" disabled={submitting} onClick={onCancel}>Cancel</Button>
        <Button type="button" variant="destructive" disabled={submitting || !target} onClick={onConfirm}>
          {submitting ? <><Loader2 aria-hidden="true" className="mr-2 h-4 w-4 animate-spin" />Requesting deletion…</>
            : target?.retry ? 'Retry deletion' : 'Delete collection'}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}
