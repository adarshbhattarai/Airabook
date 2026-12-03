import React, { useEffect, useId, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { FileText, Loader2, Maximize2, Minimize2, Sparkles, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { WorkspaceBadge, WorkspaceNotice } from '@/components/workspace/WorkspaceUI';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { formatKnowledgeFileDate, getKnowledgeFileStatus, knowledgeFileStatuses, knowledgeFileTypes } from '@/components/knowledge/knowledgeFileDisplay';
import { getAccountFileContent } from '@/services/accountFilesService';

const PREVIEW_TEXT_BYTES = 100_000;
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

function DocumentPreview({ accountId, file, expanded, onExpandedChange }) {
  const [preview, setPreview] = useState({ loading: true });
  const [attempt, setAttempt] = useState(0);
  const previewId = useId();
  const { id, name, documentType } = file;
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let url;
    setPreview({ loading: true });
    const read = async () => {
      try {
        const blob = await getAccountFileContent({ accountId, fileId: id, signal });
        if (signal.aborted) return;
        if (documentType === 'PDF') {
          if (blob.type && blob.type !== 'application/pdf') {
            throw new Error('The server returned an unexpected format for this PDF.');
          }
          url = URL.createObjectURL(blob.type ? blob : new Blob([blob], { type: 'application/pdf' }));
          setPreview({ url });
        } else {
          const text = await blob.slice(0, PREVIEW_TEXT_BYTES).text();
          if (!signal.aborted) setPreview({ text, truncated: blob.size > PREVIEW_TEXT_BYTES });
        }
      } catch (error) {
        if (!signal.aborted) setPreview({ error: error?.message || 'Unable to open this document.' });
      }
    };
    void read();
    return () => { controller.abort(); if (url) URL.revokeObjectURL(url); };
  }, [accountId, id, documentType, attempt]);

  return <section aria-label="Document preview" className={expanded ? 'flex min-h-[440px] min-w-0 flex-col rounded-xl border border-border bg-background md:col-start-2 md:row-start-1 md:row-span-3 md:min-h-0 md:rounded-none md:border-0 md:border-l' : 'min-w-0 rounded-xl border border-border bg-background'}>
    <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-4 py-2">
      <h3 className="text-base font-semibold">Preview</h3>
      <Button type="button" variant="ghost" size="sm" className="gap-2" aria-label={expanded ? 'Exit full screen' : 'Expand preview'} title={expanded ? 'Exit full screen' : 'Expand preview'} aria-expanded={expanded} aria-controls={previewId} onClick={() => onExpandedChange(!expanded)}>
        {expanded ? <Minimize2 aria-hidden="true" className="h-4 w-4" /> : <Maximize2 aria-hidden="true" className="h-4 w-4" />}<span className="hidden sm:inline">{expanded ? 'Exit full screen' : 'Full screen'}</span>
      </Button>
    </div>
    <div id={previewId} className={expanded ? 'flex min-h-0 flex-1 flex-col overflow-auto' : ''}>
    {preview.loading ? <p role="status" className="p-6 text-base text-muted-foreground">Opening document…</p>
      : preview.error ? <div className="space-y-3 p-6 text-base"><FileText aria-hidden="true" className="h-8 w-8 text-muted-foreground" /><p className="font-medium">Preview unavailable</p><p role="alert" className="leading-6 text-muted-foreground">{preview.error}</p><Button type="button" variant="outline" onClick={() => setAttempt((current) => current + 1)}>Retry preview</Button></div>
        : preview.url ? <iframe title={`PDF preview: ${name}`} src={preview.url} className={expanded ? 'min-h-0 w-full flex-1 border-0 bg-white' : 'h-[440px] w-full rounded-b-xl bg-white'} />
        : <div className={expanded ? 'mx-auto w-full max-w-5xl p-5 sm:p-8' : 'p-4 sm:p-6'}>
          {documentType === 'DOCX' && <p className="mb-4 text-sm text-muted-foreground">Text preview</p>}
          {preview.truncated && <p className="mb-4 text-sm text-muted-foreground">Showing the first 100,000 bytes of this document.</p>}
          <div className={`${expanded ? '' : 'max-h-[440px] overflow-y-auto'} break-words text-base text-foreground [overflow-wrap:anywhere]`}>
            {documentType === 'MARKDOWN'
              ? <ReactMarkdown skipHtml components={markdownComponents}>{preview.text || 'This document contains no readable text.'}</ReactMarkdown>
              : <p className="whitespace-pre-wrap">{preview.text || 'This document contains no readable text.'}</p>}
          </div>
        </div>}
    </div>
  </section>;
}

export function KnowledgeDocumentPreviewDialog({ accountId, file, collection, indexing, onDeleteFile, open, onOpenChange, onCloseAutoFocus }) {
  const [expanded, setExpanded] = useState(false);
  const id = useId();
  const statusId = getKnowledgeFileStatus(file);
  const status = knowledgeFileStatuses[statusId];
  const showIndexAction = indexing?.submit && ['uploaded', 'attention'].includes(statusId);
  const size = Number.isFinite(file.sizeBytes) ? `${(file.sizeBytes / 1024).toLocaleString(undefined, { maximumFractionDigits: 1 })} KiB` : 'Not available';
  return <Dialog open={open} onOpenChange={(next) => { onOpenChange(next); if (!next) setExpanded(false); }}>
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
            {[['Collection', collection?.name || 'Not available'], ['File type', knowledgeFileTypes[file.documentType] || file.documentType], ['File size', size], ['Date uploaded', formatKnowledgeFileDate(file.createdAt)]].map(([label, value]) => <div key={label} className="min-w-0"><dt className="text-sm text-muted-foreground">{label}</dt><dd className="mt-1 break-words [overflow-wrap:anywhere]">{value}</dd></div>)}
            <div><dt className="mb-1 text-sm text-muted-foreground">Processing status</dt><dd><WorkspaceBadge role="status" tone={status.tone}>{status.label}</WorkspaceBadge></dd></div>
          </dl>
          <WorkspaceNotice tone={status.tone} className="mt-5 text-sm">{status.description}</WorkspaceNotice>
          {statusId === 'attention' && file.vectorization?.message && <p className="mt-2 break-words text-sm text-destructive">{file.vectorization.message}</p>}
          {showIndexAction && <div className="mt-4 space-y-2">
            <Button type="button" variant="outline" className="gap-2" disabled={indexing.pending} onClick={indexing.submit}>
              {indexing.pending ? <><Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />Starting indexing…</>
                : <><Sparkles aria-hidden="true" className="h-4 w-4" />{statusId === 'attention' ? 'Retry indexing' : 'Index for AI search'}</>}
            </Button>
            {indexing.error && <p role="alert" className="break-words text-sm text-destructive">{indexing.error}</p>}
          </div>}
          {indexing?.retryStatus && <div className="mt-4 space-y-2">
            <p role="alert" className="text-sm text-destructive">Unable to refresh indexing status.</p>
            <Button type="button" variant="outline" size="sm" disabled={indexing.checking} onClick={indexing.retryStatus}>Refresh status</Button>
          </div>}
        </section>
        {open && <DocumentPreview accountId={accountId} file={file} expanded={expanded} onExpandedChange={setExpanded} />}
      </div>
      <DialogFooter className={expanded ? 'shrink-0 border-t border-border bg-card px-5 py-3 md:col-start-1 md:row-start-3 md:!flex-col md:!items-stretch md:gap-2 md:!space-x-0' : 'mt-5 gap-2'}>
        {file.canDelete === true && <Button type="button" variant="ghost" className="gap-2 text-destructive hover:text-destructive"
          onClick={(event) => onDeleteFile(file, event.currentTarget)}>
          <Trash2 aria-hidden="true" className="h-4 w-4" />Delete file
        </Button>}
        <DialogClose asChild><Button type="button" variant="outline">Close preview</Button></DialogClose>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}
