import React from 'react';
import { FileText } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { pillTabClass } from '@/components/ui/tabs';
import { fieldClass, fieldHintClass } from '@/components/create-book/fieldStyles';

const SOURCES = [['file', 'Upload a file'], ['link', 'Paste a link']];

/** Where the PDF comes from, whether to translate it, and how the import is going. */
const PdfPanel = ({ source, onSourceChange, file, onFileChange, url, onUrlChange, nepali, onNepaliChange, status, disabled }) => (
  <div data-testid="create-book-pdf-panel" className="space-y-4">
    <div role="group" aria-label="PDF source" className="flex gap-1">
      {SOURCES.map(([value, label]) => (
        <button key={value} type="button" data-testid={`pdf-source-${value}`} aria-pressed={source === value}
          className={`${pillTabClass(source === value)} disabled:pointer-events-none disabled:opacity-50`}
          onClick={() => onSourceChange(value)} disabled={disabled}>
          {label}
        </button>
      ))}
    </div>
    {source === 'file' ? (
      <label className="flex cursor-pointer items-center gap-3 rounded-control border border-dashed border-input p-4 text-control text-foreground transition-colors hover:bg-accent focus-within:ring-2 focus-within:ring-ring">
        <FileText aria-hidden="true" className="h-5 w-5 shrink-0 text-muted-foreground" />
        <span className="min-w-0 break-words">{file ? file.name : 'Choose a PDF (up to 10 MiB)'}</span>
        <input data-testid="pdf-file-input" type="file" accept="application/pdf,.pdf" className="sr-only" onChange={onFileChange} disabled={disabled} />
      </label>
    ) : (
      <div>
        <Input data-testid="pdf-url-input" type="url" aria-label="Link to a PDF" className={fieldClass} value={url}
          onChange={(event) => onUrlChange(event.target.value)} placeholder="https://example.com/my-book.pdf" disabled={disabled} />
        <p className={`mt-1.5 ${fieldHintClass}`}>Public https links only. Google Drive and Dropbox share links work.</p>
      </div>
    )}
    <div className="flex items-center justify-between gap-4">
      <span id="pdf-translate-label" className="text-control text-foreground">The PDF is in Nepali. Translate to English.</span>
      <Switch data-testid="pdf-translate-switch" aria-labelledby="pdf-translate-label" checked={nepali} onCheckedChange={onNepaliChange} disabled={disabled} />
    </div>
    <p className={fieldHintClass}>Chapters come from the PDF's bookmarks. Without bookmarks you get one chapter you can split later.</p>
    {status && <p data-testid="pdf-import-status" role="status" className="text-control font-medium text-foreground">{status}</p>}
  </div>
);

export default PdfPanel;
