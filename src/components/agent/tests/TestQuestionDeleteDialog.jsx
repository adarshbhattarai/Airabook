import { useRef, useState } from 'react';
import { Loader2, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { testErrorBody } from './testDisplay';

export default function TestQuestionDeleteDialog({ question, onDelete, onClose }) {
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');
  const cancel = useRef(null);

  const confirm = async () => {
    setDeleting(true);
    setError('');
    try {
      await onDelete(question.id);
      onClose();
    } catch (failure) {
      setError(testErrorBody(failure).message || 'Couldn’t delete the question. Try again.');
      setDeleting(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !deleting) onClose(); }}>
      <DialogContent data-testid="test-question-delete-dialog" className="max-w-lg rounded-2xl border border-border bg-card p-6 text-foreground shadow-appCard"
        onOpenAutoFocus={(event) => { event.preventDefault(); cancel.current?.focus(); }}>
        <DialogHeader>
          <DialogTitle>Delete this test question?</DialogTitle>
          <DialogDescription className="line-clamp-4 break-words">“{question.question}” won’t be asked in new tests. Past results keep it.</DialogDescription>
        </DialogHeader>
        {error && <p role="alert" className="mt-3 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
        <DialogFooter className="mt-5 gap-2">
          <Button ref={cancel} type="button" variant="outline" disabled={deleting} data-testid="test-question-delete-cancel" onClick={onClose}>Cancel</Button>
          <Button type="button" variant="destructive" disabled={deleting} data-testid="test-question-delete-confirm" onClick={() => void confirm()}>
            {deleting ? <><Loader2 aria-hidden="true" className="mr-2 h-4 w-4 animate-spin" />Deleting…</> : <><Trash2 aria-hidden="true" className="mr-2 h-4 w-4" />Delete question</>}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
