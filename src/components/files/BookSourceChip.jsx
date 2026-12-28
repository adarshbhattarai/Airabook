import React, { useEffect, useState } from 'react';
import { FileText, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { getAccountFileContent } from '@/services/accountFilesService';

const LANGUAGE_NAMES = { ne: 'Nepali', en: 'English' };

/** The original file an imported book came from, as stored on the book by the PDF import. */
export const bookSourceFile = (book) => {
  const source = book?.source;
  if (!source || source.type !== 'ACCOUNT_FILE' || !source.accountId || !source.fileId) return null;
  return {
    accountId: String(source.accountId),
    fileId: String(source.fileId),
    fileName: String(source.fileName || 'Original document'),
    documentType: source.documentType === 'MARKDOWN' ? 'MARKDOWN' : 'PDF',
    translatedFrom: LANGUAGE_NAMES[source.translatedFrom] || '',
    translatedTo: LANGUAGE_NAMES[source.translatedTo] || '',
  };
};

/** A chip under the book title that opens the source PDF (or Markdown) from My files. */
export default function BookSourceChip({ book }) {
  const source = bookSourceFile(book);
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState('');
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!open || !source) return undefined;
    const controller = new AbortController();
    let objectUrl = '';
    setUrl('');
    setText('');
    setError('');
    setLoading(true);
    getAccountFileContent({ accountId: source.accountId, fileId: source.fileId, signal: controller.signal })
      .then(async (blob) => {
        if (source.documentType === 'PDF') {
          if (blob.type && !blob.type.toLowerCase().includes('application/pdf')) {
            throw new Error('The server returned a file type that does not match this PDF.');
          }
          objectUrl = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
          setUrl(objectUrl);
        } else {
          const body = await blob.text();
          if (!controller.signal.aborted) setText(body);
        }
      })
      .catch((err) => {
        if (err?.name === 'AbortError') return;
        const status = err?.status || err?.response?.status;
        setError(status === 404
          ? 'The original file was removed from My files.'
          : status === 403
            ? 'You need access to the workspace that holds the original file.'
            : err?.message || 'Could not open the original file.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [open, source?.accountId, source?.fileId, source?.documentType, attempt]);

  if (!source) return null;
  const translated = source.translatedFrom && source.translatedTo
    ? `Translated from ${source.translatedFrom} to ${source.translatedTo}` : '';

  return (
    <>
      <Button
        type="button"
        variant="outline"
        data-testid="book-source-chip"
        onClick={() => setOpen(true)}
        title={`Open the original file: ${source.fileName}${translated ? ` · ${translated}` : ''}`}
        className="inline-flex h-7 max-w-[14rem] shrink items-center gap-1.5 rounded-control px-3 text-xs"
      >
        <FileText className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate">{source.fileName}</span>
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent data-testid="book-source-dialog" className="flex h-[92vh] max-h-[92vh] max-w-6xl flex-col gap-4 overflow-hidden rounded-2xl border border-border bg-card p-4 text-foreground shadow-appCard sm:p-6">
          <DialogHeader className="shrink-0">
            <DialogTitle className="truncate">{source.fileName}</DialogTitle>
            <DialogDescription>Original {source.documentType === 'PDF' ? 'PDF' : 'document'} this book was imported from{translated ? ` · ${translated}` : ''}</DialogDescription>
          </DialogHeader>
          <div className="min-h-0 flex-1 overflow-hidden rounded-xl border border-border bg-app-gray-100">
            {loading && <div role="status" className="flex h-full items-center justify-center text-sm text-muted-foreground"><Loader2 className="mr-2 h-4 w-4 animate-spin" />Opening the original…</div>}
            {!loading && error && (
              <div role="alert" data-testid="book-source-error" className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
                <p className="text-sm text-red-600">{error}</p>
                <Button type="button" variant="outline" onClick={() => setAttempt((current) => current + 1)}>Try again</Button>
              </div>
            )}
            {!loading && !error && url && <iframe data-testid="book-source-frame" title={`Original PDF: ${source.fileName}`} src={url} className="h-full w-full bg-white" />}
            {!loading && !error && !url && text && <pre className="h-full overflow-y-auto whitespace-pre-wrap break-words bg-background p-5 text-sm leading-6 sm:p-8">{text}</pre>}
          </div>
          <div className="flex shrink-0 justify-end"><Button type="button" variant="outline" data-testid="book-source-close" onClick={() => setOpen(false)}>Close</Button></div>
        </DialogContent>
      </Dialog>
    </>
  );
}
