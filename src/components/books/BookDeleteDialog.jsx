import React, { useEffect, useState } from 'react';
import BookDeletePreview from '@/components/books/BookDeletePreview';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, dialogCardClass } from '@/components/ui/dialog';
import { loadBookDeletionPreview } from '@/services/bookDeletionService';

const BookDeleteDialog = ({ bookId, title, open, onOpenChange, onConfirm }) => {
  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(false);

  // Show what will be deleted (album media, My files source) when the confirmation opens.
  useEffect(() => {
    if (!open) return undefined;
    let cancelled = false;
    setLoading(true);
    loadBookDeletionPreview(bookId)
      .then((result) => { if (!cancelled) setPreview(result); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [open, bookId]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-testid="book-delete-dialog" className={`${dialogCardClass} max-w-md`}>
        <DialogHeader className="!text-left">
          <DialogTitle>Delete book?</DialogTitle>
          <DialogDescription>"{title}" and everything made for it will be deleted. This can't be undone.</DialogDescription>
        </DialogHeader>
        <BookDeletePreview preview={preview} loading={loading} />
        <div className="mt-6 flex justify-end gap-2">
          <Button data-testid="book-delete-cancel" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button data-testid="book-delete-confirm" variant="destructive" onClick={onConfirm}>Delete book</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default BookDeleteDialog;
