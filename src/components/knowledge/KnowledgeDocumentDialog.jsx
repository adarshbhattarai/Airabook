import React, { useEffect, useId, useState } from 'react';
import ConfirmKnowledgeRemoval from '@/components/knowledge/ConfirmKnowledgeRemoval';
import ReactMarkdown from 'react-markdown';
import { FileText, Maximize2, Minimize2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { WorkspaceBadge, WorkspaceNotice } from '@/components/workspace/WorkspaceUI';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';

const statusDetails = {
  ready: { label: 'Ready', tone: 'success', text: 'This sample shows a document that is ready for AI search.' },
  processing: { label: 'Processing', tone: 'warning', text: 'This sample shows a document being processed. Previewing a file does not make it ready for AI search.' },
  attention: { label: 'Need attention', tone: 'danger', text: 'Text extraction failed for this sample document. It is not ready for AI search.' },
  uploaded: { label: 'Session only', tone: 'info', text: 'This file is available in your current session. It has not been saved or indexed for AI search.' },
};
const markdownComponents = {
  h1: ({ children }) => <h3 className="mb-4 text-xl font-semibold">{children}</h3>,
  h2: ({ children }) => <h4 className="mb-3 mt-5 text-lg font-semibold">{children}</h4>,
  h3: ({ children }) => <h5 className="mb-2 mt-4 font-semibold">{children}</h5>,
  p: ({ children }) => <p className="mb-3 leading-7">{children}</p>,
  ul: ({ children }) => <ul className="mb-4 list-disc space-y-1 pl-5">{children}</ul>,
  ol: ({ children }) => <ol className="mb-4 list-decimal space-y-1 pl-5">{children}</ol>,
  a: ({ children }) => <span className="text-primary underline">{children}</span>,
  img: ({ alt }) => <span className="text-muted-foreground">[Image omitted{alt ? `: ${alt}` : ''}]</span>,
  pre: ({ children }) => <pre className="mb-4 overflow-x-auto rounded-lg bg-muted p-3 text-sm">{children}</pre>,
};

function DocumentPreview({ file, expanded, onExpandedChange }) {
  const [preview, setPreview] = useState({ loading: true });
  const previewId = useId();
  useEffect(() => {
    let active = true;
    let url;
    setPreview({ loading: true });
    const read = async () => {
      try {
        if (!file.sourceFile) {
          setPreview(file.previewText ? { text: file.previewText, sample: true } : { error: file.previewError || 'No preview is available for this sample.' });
          return;
        }
        if (file.type === 'MD') {
          const text = await file.sourceFile.slice(0, 100_000).text();
          if (active) setPreview({ text, truncated: file.sourceFile.size > 100_000 });
        } else if (file.type === 'PDF') {
          const signature = await file.sourceFile.slice(0, 5).text();
          if (!active) return;
          if (signature !== '%PDF-') { setPreview({ error: 'This file could not be opened as a PDF. Its contents do not have a valid PDF header.' }); return; }
          url = URL.createObjectURL(new Blob([file.sourceFile], { type: 'application/pdf' }));
          setPreview({ url });
        } else {
          setPreview({ error: 'Local Word previews will be available after backend integration. You can still view this document’s details.' });
        }
      } catch {
        if (active) setPreview({ error: 'Unable to read this file. Close the dialog and try again.' });
      }
    };
    void read();
    return () => { active = false; if (url) URL.revokeObjectURL(url); };
  }, [file]);

  return <section aria-label="Document preview" className={expanded ? 'flex min-h-[440px] min-w-0 flex-col rounded-xl border border-border bg-background md:col-start-2 md:row-start-1 md:row-span-3 md:min-h-0 md:rounded-none md:border-0 md:border-l' : 'min-w-0 rounded-xl border border-border bg-background'}>
    <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-4 py-2">
      <h3 className="text-base font-semibold">Preview</h3>
      <Button type="button" variant="ghost" size="sm" className="gap-2" aria-label={expanded ? 'Exit full screen' : 'Expand preview'} title={expanded ? 'Exit full screen' : 'Expand preview'} aria-expanded={expanded} aria-controls={previewId} onClick={() => onExpandedChange(!expanded)}>
        {expanded ? <Minimize2 aria-hidden="true" className="h-4 w-4" /> : <Maximize2 aria-hidden="true" className="h-4 w-4" />}<span className="hidden sm:inline">{expanded ? 'Exit full screen' : 'Full screen'}</span>
      </Button>
    </div>
    <div id={previewId} className={expanded ? 'flex min-h-0 flex-1 flex-col overflow-auto' : ''}>
    {preview.loading ? <p role="status" className="p-6 text-base text-muted-foreground">Opening document…</p>
      : preview.error ? <div className="space-y-3 p-6 text-base"><FileText aria-hidden="true" className="h-8 w-8 text-muted-foreground" /><p className="font-medium">Preview unavailable</p><p role="alert" className="leading-6 text-muted-foreground">{preview.error}</p></div>
        : preview.url ? <>
          <p className={expanded ? 'sr-only' : 'shrink-0 px-4 py-2 text-sm text-muted-foreground'}>Local PDF preview. If your browser cannot display it, document details remain available.</p>
          <iframe title={`PDF preview: ${file.name}`} src={preview.url} className={expanded ? 'min-h-0 w-full flex-1 border-0 bg-white' : 'h-[440px] w-full rounded-b-xl bg-white'} />
        </> : <div className={expanded ? 'mx-auto w-full max-w-5xl p-5 sm:p-8' : 'p-4 sm:p-6'}>
          {preview.sample && <p className="mb-4 text-sm text-muted-foreground">Sample text preview · Illustrative content, not an original file. Word and PDF layouts may differ.</p>}
          {preview.truncated && <p className="mb-4 text-sm text-muted-foreground">Showing the first 100,000 bytes of this document.</p>}
          <div className={`${expanded ? '' : 'max-h-[440px] overflow-y-auto'} break-words text-base text-foreground [overflow-wrap:anywhere]`}>
            <ReactMarkdown skipHtml components={markdownComponents}>{preview.text || 'This document contains no readable text.'}</ReactMarkdown>
          </div>
        </div>}
    </div>
  </section>;
}

export default function KnowledgeDocumentDialog({ file, collection, onRemove }) {
  const [open, setOpen] = useState(false);
  return <KnowledgeDocumentPreviewDialog file={file} collection={collection} onRemove={onRemove} open={open} onOpenChange={setOpen}>
    <DialogTrigger asChild><button type="button" aria-label={`View details for ${file.name}`} className="max-w-full break-words rounded-sm text-left font-medium underline-offset-4 [overflow-wrap:anywhere] hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{file.name}</button></DialogTrigger>
  </KnowledgeDocumentPreviewDialog>;
}

export function KnowledgeDocumentPreviewDialog({ file, collection, onRemove, open, onOpenChange, onCloseAutoFocus, children }) {
  const [expanded, setExpanded] = useState(false);
  const id = useId();
  const status = statusDetails[file.status] || { label: 'Unknown', tone: 'neutral', text: 'Processing status is unavailable.' };
  const size = Number.isFinite(file.sizeBytes) ? `${(file.sizeBytes / 1024).toLocaleString(undefined, { maximumFractionDigits: 1 })} KiB` : 'Not available';
  return <Dialog open={open} onOpenChange={(next) => { onOpenChange(next); if (!next) setExpanded(false); }}>
    {children}
    <DialogContent className={expanded ? '!fixed inset-0 flex h-[100dvh] !w-screen max-w-none flex-col overflow-hidden rounded-none border-0 bg-card p-0 text-foreground md:grid md:grid-cols-[280px_minmax(0,1fr)] md:grid-rows-[auto_minmax(0,1fr)_auto]' : 'max-h-[calc(100dvh-2rem)] max-w-5xl overflow-y-auto rounded-2xl border border-border bg-card p-5 text-foreground shadow-2xl sm:p-6'}
      onCloseAutoFocus={onCloseAutoFocus}
      onEscapeKeyDown={(event) => { if (expanded) { event.preventDefault(); setExpanded(false); } }}>
      <DialogHeader className={expanded ? 'relative min-w-0 shrink-0 border-b border-border px-5 py-4 pr-12 !text-left md:col-start-1 md:row-start-1' : 'pr-9 !text-left'}>
        <DialogTitle className="break-words !text-xl leading-7 [overflow-wrap:anywhere]">{file.name}</DialogTitle>
        <DialogDescription className="!text-base text-muted-foreground">Document details and preview</DialogDescription>
        <DialogClose asChild><Button type="button" variant="ghost" size="icon" className="absolute right-3 top-3 h-8 w-8" aria-label="Close document details"><X aria-hidden="true" className="h-4 w-4" /></Button></DialogClose>
      </DialogHeader>
      <div className={expanded ? 'grid min-h-0 min-w-0 flex-1 grid-cols-1 gap-5 overflow-y-auto p-5 md:contents' : 'mt-5 grid min-w-0 gap-5 md:grid-cols-[220px_minmax(0,1fr)]'}>
        <section aria-labelledby={id} className={expanded ? 'min-w-0 md:col-start-1 md:row-start-2 md:min-h-0 md:overflow-y-auto md:p-5' : 'min-w-0'}>
          <h2 id={id} className="mb-4 text-base font-semibold">Document information</h2>
          <dl className="grid grid-cols-2 gap-4 text-base md:grid-cols-1">
            {[['Collection', collection?.name || 'Not available'], ['File type', file.type], ['File size', size], ['Uploaded by', file.uploadedBy], ['Date uploaded', new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(`${file.uploadedAt}T12:00:00`))]].map(([label, value]) => <div key={label} className="min-w-0"><dt className="text-sm text-muted-foreground">{label}</dt><dd className="mt-1 break-words [overflow-wrap:anywhere]">{value}</dd></div>)}
            <div><dt className="mb-1 text-sm text-muted-foreground">Processing status</dt><dd><WorkspaceBadge tone={status.tone}>{status.label}</WorkspaceBadge></dd></div>
          </dl>
          <WorkspaceNotice tone={status.tone} className="mt-5 text-sm">{status.text}</WorkspaceNotice>
        </section>
        {open && <DocumentPreview file={file} expanded={expanded} onExpandedChange={setExpanded} />}
      </div>
      <DialogFooter className={expanded ? 'shrink-0 border-t border-border bg-card px-5 py-3 md:col-start-1 md:row-start-3 md:!flex-col md:!items-stretch md:gap-2 md:!space-x-0' : 'mt-5'}>{onRemove && <ConfirmKnowledgeRemoval name={file.name} onConfirm={onRemove} />}<DialogClose asChild><Button type="button" variant="outline">Close preview</Button></DialogClose></DialogFooter>
    </DialogContent>
  </Dialog>;
}
