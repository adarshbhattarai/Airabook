import React from 'react';
import { Loader2 } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { formatFileSize } from '@/services/accountFilesService';

const MARKDOWN_COMPONENTS = {
  h1: ({ children }) => <h1 className="mb-4 mt-7 text-2xl font-semibold text-foreground">{children}</h1>,
  h2: ({ children }) => <h2 className="mb-3 mt-6 text-xl font-semibold text-foreground">{children}</h2>,
  h3: ({ children }) => <h3 className="mb-2 mt-5 text-lg font-semibold text-foreground">{children}</h3>,
  p: ({ children }) => <p className="mb-4 whitespace-pre-wrap leading-7 text-foreground">{children}</p>,
  ul: ({ children }) => <ul className="mb-4 list-disc space-y-1 pl-6 text-foreground">{children}</ul>,
  ol: ({ children }) => <ol className="mb-4 list-decimal space-y-1 pl-6 text-foreground">{children}</ol>,
  li: ({ children }) => <li className="pl-1 leading-7">{children}</li>,
  blockquote: ({ children }) => <blockquote className="mb-4 border-l-4 border-border pl-4 text-muted-foreground">{children}</blockquote>,
  pre: ({ children }) => <pre className="mb-4 overflow-x-auto rounded-lg bg-muted p-4 text-sm text-foreground">{children}</pre>,
  code: ({ children, className }) => <code className={`${className || ''} rounded bg-muted px-1 py-0.5 font-mono text-sm text-foreground`}>{children}</code>,
  a: ({ href, children }) => <a href={href} target="_blank" rel="noreferrer" className="underline underline-offset-2">{children}</a>,
  hr: () => <hr className="my-6 border-border" />,
  img: ({ alt }) => <span className="text-sm italic text-muted-foreground">[Image preview unavailable{alt ? `: ${alt}` : ''}]</span>,
};

/** Shows a file with links to the books made from it. `preview` comes from `useFilePreview`. */
export default function FilePreviewDialog({ preview, books: previewBooks, onCreateBook: startExecute }) {
  const navigate = useNavigate();
  const { previewFile, previewUrl, previewText, previewLoading, previewError, setPreviewAttempt, closePreview } = preview;
  return (
    <Dialog open={!!previewFile} onOpenChange={(open) => { if (!open) closePreview(); }}>
      <DialogContent className="flex h-[92vh] max-h-[92vh] max-w-6xl flex-col gap-4 overflow-hidden border border-border bg-card p-4 text-foreground shadow-appFloating sm:p-6">
        <DialogHeader className="shrink-0 !text-left">
          <DialogTitle className="truncate">{previewFile?.name || 'PDF preview'}</DialogTitle>
          <DialogDescription>{previewFile?.documentType === 'DOCX' ? 'Word text preview · layout may differ' : `${previewFile?.documentType || 'Document'} preview`} · {formatFileSize(previewFile?.sizeBytes)}</DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-hidden rounded-card border border-border bg-muted">
          {previewLoading && <div role="status" className="flex h-full items-center justify-center text-control text-muted-foreground"><Loader2 className="mr-2 h-4 w-4 animate-spin" />Opening document…</div>}
          {!previewLoading && previewError && <div role="alert" className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center"><p className="text-control text-destructive">{previewError}</p><Button type="button" variant="outline" onClick={() => setPreviewAttempt((current) => current + 1)}>Try again</Button></div>}
          {!previewLoading && previewFile?.documentType === 'PDF' && previewUrl && <iframe title={`PDF preview: ${previewFile?.name || 'document'}`} src={previewUrl} className="h-full w-full bg-white" />}
          {!previewLoading && previewFile?.documentType === 'MARKDOWN' && <div className="h-full overflow-y-auto bg-background p-5 sm:p-8"><article className="mx-auto max-w-3xl"><ReactMarkdown components={MARKDOWN_COMPONENTS}>{previewText}</ReactMarkdown></article></div>}
          {!previewLoading && previewFile?.documentType === 'DOCX' && <div className="h-full overflow-y-auto bg-background p-5 sm:p-8"><article className="mx-auto max-w-3xl whitespace-pre-wrap break-words text-base leading-7 text-foreground">{previewText || 'This Word document contains no readable text.'}</article></div>}
        </div>
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2" data-testid="file-preview-actions">
          {previewBooks.filter((book) => book.canOpen).map((book) => <Button key={book.bookId} type="button" data-testid="file-preview-open-book"
            onClick={() => { closePreview(); navigate(`/book/${encodeURIComponent(book.bookId)}`); }}>Open book: {book.title}</Button>)}
          {previewBooks.some((book) => book.running) && <span className="text-control text-muted-foreground">Creating a book from this file…</span>}
          {['PDF', 'MARKDOWN'].includes(previewFile?.documentType) && <Button type="button" variant="outline" data-testid="file-preview-create-book"
            onClick={() => { const file = previewFile; closePreview(); startExecute(file); }}>{previewBooks.length ? 'Create another book' : 'Create or add to a book'}</Button>}
          <Button type="button" variant="outline" onClick={closePreview}>Close preview</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
