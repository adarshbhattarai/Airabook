import React, { useEffect, useId, useRef, useState } from 'react';
import { Check, FileText, Upload, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { inputClassName } from '@/components/ui/input';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';

const MAX_BYTES = 5 * 1024 * 1024;
const mimeTypes = {
  pdf: ['application/pdf'],
  docx: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  md: ['text/plain', 'text/markdown', 'text/x-markdown'],
  markdown: ['text/plain', 'text/markdown', 'text/x-markdown'],
};
const validate = (file) => {
  if (file.size > MAX_BYTES) return 'Files must be 5 MiB or smaller.';
  if (!file.size) return 'This file is empty.';
  const dot = file.name.lastIndexOf('.');
  const extension = dot > 0 ? file.name.slice(dot + 1).toLowerCase() : '';
  if (!mimeTypes[extension]) return 'Choose a PDF, Word (.docx), or Markdown file.';
  if (file.type && file.type !== 'application/octet-stream' && !mimeTypes[extension].includes(file.type)) return 'The file type does not match its extension.';
  return '';
};
const sizeLabel = (bytes) => bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(2)} MiB` : `${Math.max(1, Math.ceil(bytes / 1024))} KiB`;

export default function KnowledgeUploadDialog({ collections, collectionId = '', onUploadFile, triggerLabel = 'Upload files', triggerSize = 'default', onCloseAutoFocus }) {
  const [open, setOpen] = useState(false);
  const [destination, setDestination] = useState(collectionId);
  const [items, setItems] = useState([]);
  const [message, setMessage] = useState('');
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const input = useRef(null);
  const activeUpload = useRef(null);
  const id = useId();
  useEffect(() => () => activeUpload.current?.abort(), []);

  const changeOpen = (next) => {
    if (activeUpload.current) return;
    setOpen(next);
    setDestination(collectionId);
    setItems([]);
    setMessage('');
    setDragging(false);
  };

  const addFiles = (files) => {
    if (activeUpload.current) return;
    const incoming = Array.from(files || []);
    setItems((previous) => {
      const next = [...previous];
      for (const file of incoming) {
        if (next.some((item) => item.file.name === file.name && item.file.size === file.size && item.file.lastModified === file.lastModified)) continue;
        const error = validate(file);
        next.push({ id: crypto.randomUUID(), file, error, status: error ? 'invalid' : 'selected' });
      }
      return next;
    });
    setMessage('');
  };

  const addDocuments = async () => {
    if (activeUpload.current) return;
    if (!collections.some((collection) => collection.id === destination)) { setMessage('Choose a collection first.'); return; }
    const pending = items.filter((item) => ['selected', 'failed'].includes(item.status));
    if (!pending.length) return;
    const controller = new AbortController();
    activeUpload.current = controller;
    setUploading(true);
    setMessage('');
    const updateItem = (id, changes) => setItems((previous) => previous.map((item) => item.id === id ? { ...item, ...changes } : item));
    let uploaded = 0;
    try {
      for (const item of pending) {
        updateItem(item.id, { status: 'uploading', error: '' });
        try {
          await onUploadFile({ file: item.file, groupId: destination, signal: controller.signal });
          if (controller.signal.aborted) return;
          updateItem(item.id, { status: 'uploaded' });
          uploaded += 1;
        } catch (error) {
          if (controller.signal.aborted) return;
          updateItem(item.id, { status: 'failed', error: error?.message || 'Unable to upload this file.' });
        }
      }
      const failed = pending.length - uploaded;
      setMessage(`${uploaded} ${uploaded === 1 ? 'file' : 'files'} uploaded.${failed ? ' Retry the files that failed.' : ''}`);
    } finally {
      activeUpload.current = null;
      if (!controller.signal.aborted) setUploading(false);
    }
  };
  const hasPendingFiles = items.some((item) => ['selected', 'failed'].includes(item.status));
  const hasUploads = items.some((item) => item.status === 'uploaded');
  const hasNewFiles = items.some((item) => item.status === 'selected');
  const statusLabels = { invalid: 'Needs attention', selected: 'Ready to upload', uploading: 'Uploading…', uploaded: 'Uploaded', failed: 'Upload failed' };

  return <Dialog open={open} onOpenChange={changeOpen}>
    <DialogTrigger asChild><Button type="button" size={triggerSize} className="gap-2" disabled={!collections.length} title={!collections.length ? 'Create a collection before adding files' : undefined}><Upload aria-hidden="true" className="h-4 w-4" />{triggerLabel}</Button></DialogTrigger>
    <DialogContent className="max-h-[calc(100dvh-2rem)] max-w-2xl overflow-y-auto rounded-2xl border border-border bg-card p-6 text-foreground shadow-2xl sm:p-8" onCloseAutoFocus={onCloseAutoFocus}>
      <DialogHeader className="pr-8 !text-left">
        <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary"><Upload aria-hidden="true" className="h-6 w-6" /></span>
        <DialogTitle className="!text-2xl">Upload files</DialogTitle>
        <DialogDescription className="mt-2 !text-base leading-7 text-muted-foreground">Keep your team’s documents together in a collection.</DialogDescription>
      </DialogHeader>
      <DialogClose asChild><Button variant="ghost" size="icon" className="absolute right-3 top-3 h-8 w-8" aria-label="Close upload dialog" disabled={uploading}><X aria-hidden="true" className="h-4 w-4" /></Button></DialogClose>
      <div className="mt-6 space-y-5">
        <div className="space-y-2"><label htmlFor={`${id}-collection`} className="text-base font-medium">Collection</label>
          <select id={`${id}-collection`} className={inputClassName} value={destination} disabled={!!collectionId || uploading || hasUploads} onChange={(event) => { setDestination(event.target.value); setMessage(''); }}>
            <option value="">Choose a collection</option>{collections.map((collection) => <option key={collection.id} value={collection.id}>{collection.name}</option>)}
          </select>
        </div>
        <div role="group" aria-label="File drop zone" onDragOver={(event) => { event.preventDefault(); if (!uploading) setDragging(true); }} onDragLeave={() => setDragging(false)}
          onDrop={(event) => { event.preventDefault(); setDragging(false); addFiles(event.dataTransfer.files); }}
          className={`rounded-2xl border border-dashed px-4 py-7 sm:py-8 text-center ${dragging ? 'border-primary bg-primary/10' : 'border-border bg-muted/30'}`}>
          <Upload aria-hidden="true" className="mx-auto mb-3 h-7 w-7 text-primary" />
          <p className="text-base font-semibold">Drag and drop your documents here</p>
          <p className="mt-2 text-sm text-muted-foreground">PDF, DOCX, MD · Maximum 5 MiB per file</p>
          <input ref={input} type="file" multiple accept=".pdf,.docx,.md,.markdown" className="sr-only" tabIndex={-1} aria-label="Choose upload files" disabled={uploading}
            onChange={(event) => { addFiles(event.target.files); event.target.value = ''; }} />
          <Button type="button" variant="outline" size="sm" className="mt-5" disabled={uploading} onClick={() => input.current?.click()}>Choose files</Button>
        </div>
        {items.length > 0 && <div><p className="mb-3 text-sm font-medium">Selected files ({items.length})</p><ul aria-label="Selected files" className="max-h-56 space-y-2 overflow-y-auto">
          {items.map((item) => <li key={item.id} className="rounded-xl border border-border p-3">
            <div className="flex items-start gap-2"><FileText aria-hidden="true" className="mt-1 h-4 w-4 shrink-0 text-primary" />
              <div className="min-w-0 flex-1"><p className="break-all text-base font-medium">{item.file.name}</p><p className="mt-2 text-sm text-muted-foreground">{sizeLabel(item.file.size)} · {statusLabels[item.status]}</p></div>
              {item.status === 'uploaded' && <Check aria-hidden="true" className="mt-1 h-5 w-5 shrink-0 text-primary" />}
              {item.status !== 'uploaded' && <Button type="button" variant="ghost" size="icon" className="h-8 w-8 shrink-0" aria-label={`Remove ${item.file.name}`} disabled={uploading} onClick={() => setItems((previous) => previous.filter((entry) => entry.id !== item.id))}><X aria-hidden="true" className="h-4 w-4" /></Button>}
            </div>
            {item.error && <p role="alert" className="mt-2 text-sm text-destructive">{item.error}</p>}
          </li>)}
        </ul></div>}
        {message && <p role="status" className="text-base text-primary">{message}</p>}
      </div>
      <DialogFooter className="mt-6 gap-3 border-t border-border pt-5 sm:gap-2">
        <DialogClose asChild><Button type="button" variant="outline" disabled={uploading}>{hasUploads ? 'Done' : 'Cancel'}</Button></DialogClose>
        <Button type="button" disabled={uploading || !hasPendingFiles || !destination} onClick={addDocuments}>{uploading ? 'Uploading…' : hasPendingFiles && !hasNewFiles ? 'Retry failed uploads' : 'Add files'}</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}
