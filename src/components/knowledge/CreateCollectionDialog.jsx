import React, { useId, useRef, useState } from 'react';
import { FolderPlus, Pencil, Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter,
  DialogHeader, DialogTitle, DialogTrigger,
} from '@/components/ui/dialog';

export default function CreateCollectionDialog({ collections, onCreate, collection, onSave, disabled = false, triggerLabel = 'New collection', onCloseAutoFocus }) {
  const editing = !!collection;
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const submitting = useRef(false);
  const id = useId();
  const nameInput = useRef(null);

  const changeOpen = (nextOpen) => {
    if (submitting.current) return;
    setOpen(nextOpen);
    setName(collection?.name || '');
    setDescription(collection?.description || '');
    setError('');
  };

  const submit = async (event) => {
    event.preventDefault();
    if (submitting.current) return;
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Enter a collection name.');
      return;
    }
    if (collections.some((item) => item.id !== collection?.id && item.name.toLowerCase() === trimmedName.toLowerCase())) {
      setError('A collection with this name already exists. Choose a different name.');
      return;
    }
    submitting.current = true;
    setSaving(true);
    setError('');
    try {
      if (editing) await onSave(collection.id, { name: trimmedName, description: description.trim() });
      else await onCreate({ name: trimmedName, description: description.trim() });
      submitting.current = false;
      changeOpen(false);
    } catch (failure) {
      setError(failure.status === 409 ? 'A collection with this name already exists. Choose a different name.'
        : failure.status === 403 ? 'You do not have permission to save this collection.'
          : failure.status === 404 ? 'This collection is no longer available. Reload the page to refresh your collections.'
            : 'Unable to save the collection. Please try again.');
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <Button disabled={disabled} type="button" variant={editing ? 'outline' : 'default'} size={editing ? 'sm' : 'default'} className="gap-2" aria-label={editing ? `Edit ${collection.name}` : undefined}>{editing ? <Pencil aria-hidden="true" className="h-4 w-4" /> : <Plus aria-hidden="true" className="h-4 w-4" />}{editing ? 'Edit collection' : triggerLabel}</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-2rem)] max-w-lg overflow-y-auto rounded-2xl border border-border bg-card p-5 text-foreground shadow-2xl sm:p-6"
        onOpenAutoFocus={(event) => { event.preventDefault(); nameInput.current?.focus(); }}
        onCloseAutoFocus={onCloseAutoFocus}>
        <DialogClose asChild>
          <Button type="button" variant="ghost" size="icon" disabled={saving} className="absolute right-3 top-3 h-8 w-8" aria-label={editing ? 'Close edit collection dialog' : 'Close create collection dialog'}>
            <X aria-hidden="true" className="h-4 w-4" />
          </Button>
        </DialogClose>
        <DialogHeader className="pr-6 !text-left">
          <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <FolderPlus aria-hidden="true" className="h-5 w-5" />
          </span>
          <DialogTitle className="!text-xl">{editing ? 'Edit collection' : 'Create collection'}</DialogTitle>
          <DialogDescription className="!text-base leading-7 text-muted-foreground">{editing ? 'Update the name and description for your team.' : 'Give related knowledge a home with a collection for your team.'}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="mt-6 space-y-5">
          <div className="space-y-2">
            <label htmlFor={`${id}-name`} className="block text-base font-medium">Collection name <span className="text-muted-foreground">(required)</span></label>
            <Input ref={nameInput} id={`${id}-name`} value={name} disabled={saving} maxLength={80} required autoComplete="off"
              placeholder="e.g. HR policies"
              aria-invalid={!!error} aria-describedby={error ? `${id}-error` : undefined}
              onChange={(event) => { setName(event.target.value); setError(''); }} />
            {error && <p id={`${id}-error`} role="alert" className="text-base text-destructive">{error}</p>}
          </div>
          <div className="space-y-2">
            <label htmlFor={`${id}-description`} className="block text-base font-medium">Description <span className="text-muted-foreground">(optional)</span></label>
            <Textarea id={`${id}-description`} value={description} disabled={saving} maxLength={500} rows={4}
              placeholder="What knowledge will this collection contain?"
              aria-describedby={`${id}-description-help`} onChange={(event) => setDescription(event.target.value)} />
            <p id={`${id}-description-help`} className="text-sm text-muted-foreground">Help your team understand what belongs here. Up to 500 characters.</p>
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <DialogClose asChild><Button disabled={saving} type="button" variant="outline">Cancel</Button></DialogClose>
            <Button type="submit" disabled={saving} aria-busy={saving}>{saving ? 'Saving…' : editing ? 'Save changes' : 'Create collection'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
