import React from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, dialogCardClass } from '@/components/ui/dialog';

/** Asks before an album, or one photo or video, is deleted for good. */
const DeleteAssetsDialog = ({ open, title, description, deleting, onCancel, onConfirm }) => (
  <Dialog open={open} onOpenChange={(next) => !next && onCancel()}>
    <DialogContent className={`${dialogCardClass} max-w-md`}>
      <DialogHeader className="!text-left">
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
      </DialogHeader>
      <div className="mt-6 flex justify-end gap-2">
        <Button variant="outline" onClick={onCancel} disabled={deleting}>Cancel</Button>
        <Button variant="destructive" onClick={onConfirm} disabled={deleting}>
          {deleting ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Deleting...</> : 'Delete'}
        </Button>
      </div>
    </DialogContent>
  </Dialog>
);

export default DeleteAssetsDialog;
