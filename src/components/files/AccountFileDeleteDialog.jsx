import React, { useRef } from 'react';
import { Loader2, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';

export default function AccountFileDeleteDialog({ file, deleting, error, onCancel, onConfirm, onCloseAutoFocus }) {
  const cancel = useRef(null);
  return <Dialog open={!!file} onOpenChange={(open) => { if (!open && !deleting) onCancel(); }}>
    <DialogContent
      className="max-w-lg rounded-2xl border border-border bg-card p-6 text-foreground shadow-appCard"
      onOpenAutoFocus={(event) => {
        event.preventDefault();
        cancel.current?.focus();
      }}
      onCloseAutoFocus={onCloseAutoFocus}
    >
      <DialogHeader>
        <DialogTitle>Delete this file permanently?</DialogTitle>
        <DialogDescription className="break-words">
          Delete “{file?.name}” from {file?.groupId ? 'Knowledge Base and My Files' : 'My Files'}. Its conversation and page links and any AI search index will also be removed. This cannot be undone.
        </DialogDescription>
      </DialogHeader>
      {error && <p role="alert" className="mt-3 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
      <DialogFooter className="mt-5 gap-2">
        <Button ref={cancel} type="button" variant="outline" disabled={deleting} onClick={onCancel}>Cancel</Button>
        <Button type="button" variant="destructive" disabled={deleting || !file} onClick={onConfirm}>
          {deleting ? <><Loader2 aria-hidden="true" className="mr-2 h-4 w-4 animate-spin" />Deleting…</> : <><Trash2 aria-hidden="true" className="mr-2 h-4 w-4" />Delete file</>}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}
