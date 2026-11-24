import React, { useRef, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';

export default function ConfirmKnowledgeRemoval({ name, kind = 'document', documentCount = 0, onConfirm, compact = false }) {
  const [open, setOpen] = useState(false);
  const cancel = useRef(null);
  const collection = kind === 'collection';
  const action = collection ? 'Delete collection' : 'Remove document';
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger asChild><Button type="button" variant="ghost" size={compact ? 'icon' : 'sm'} aria-label={`${collection ? 'Delete collection' : 'Remove document'} ${name}`}
      className="shrink-0 gap-2 text-destructive hover:bg-destructive/10 hover:text-destructive"><Trash2 aria-hidden="true" className="h-4 w-4" />{!compact && (collection ? 'Delete collection' : 'Remove document')}</Button></DialogTrigger>
    <DialogContent className="max-h-[calc(100dvh-2rem)] max-w-lg overflow-y-auto rounded-2xl border border-border bg-card p-6 text-foreground shadow-2xl"
      onOpenAutoFocus={(event) => { event.preventDefault(); cancel.current?.focus(); }}>
      <DialogHeader className="!text-left">
        <DialogTitle className="!text-xl">{action}?</DialogTitle>
        <DialogDescription className="!text-base leading-7 text-muted-foreground">
          {collection ? <>Delete <span className="break-all font-medium text-foreground">{name}</span>{documentCount ? <> and its {documentCount} {documentCount === 1 ? 'document' : 'documents'}</> : ''} from this session?</>
            : <>Remove <span className="break-all font-medium text-foreground">{name}</span> from its collection and the Knowledge Base file list?</>}
        </DialogDescription>
      </DialogHeader>
      <p className="mt-4 rounded-xl bg-muted/50 p-4 text-sm leading-6 text-muted-foreground">This change applies to the current session only. Original files on your computer are unaffected. Reloading restores the sample data.</p>
      <DialogFooter className="mt-6 gap-2 sm:gap-0">
        <DialogClose asChild><Button ref={cancel} type="button" variant="outline">Cancel</Button></DialogClose>
        <Button type="button" variant="destructive" onClick={() => { setOpen(false); onConfirm(); }}>{action}</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}
