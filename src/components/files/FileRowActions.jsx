import React from 'react';
import { BookOpen, Loader2, RefreshCw, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import FileReadSwitch from '@/components/files/FileReadSwitch';
import { canIndexKnowledgeFile } from '@/components/knowledge/knowledgeFileDisplay';

// Fixed slots keep controls aligned even when a format or permission disables an action.
export default function FileRowActions({ file, enabled, busy, failed, error, onRead, onCreateBook, onDelete }) {
  const canCreateBook = ['PDF', 'MARKDOWN'].includes(file.documentType);
  return <div>
    <div className="grid grid-cols-[100px_36px_36px] items-center gap-2">
      <div className="flex items-center gap-1">
        <FileReadSwitch name={file.name} supported={canIndexKnowledgeFile(file)} enabled={enabled} busy={busy} onRead={onRead} />
        {busy ? <Loader2 aria-label="Enabling AI reading" className="h-3.5 w-3.5 animate-spin" /> : failed && <button type="button" aria-label={`Retry reading ${file.name}`} title="Retry reading" onClick={onRead} className="rounded p-0.5 text-app-iris focus-visible:ring-2 focus-visible:ring-app-iris"><RefreshCw className="h-3.5 w-3.5" /></button>}
      </div>
      <Button type="button" size="icon" variant="appOutline" className="h-9 w-9" disabled={!canCreateBook} title={canCreateBook ? 'Create or add to a book' : 'Book creation is unavailable for this format'} aria-label={`Create book from ${file.name}`} onClick={onCreateBook}><BookOpen className="h-4 w-4" /></Button>
      <Button type="button" size="icon" variant="appGhost" className="h-9 w-9 text-red-600 hover:bg-red-50 hover:text-red-700" disabled={file.canDelete === false} title={file.canDelete === false ? 'You do not have permission to delete this file' : 'Delete file'} aria-label={`Delete ${file.name}`} onClick={onDelete}><Trash2 className="h-4 w-4" /></Button>
    </div>
    {error && <p role="alert" className="mt-2 break-words text-xs text-destructive">{error}</p>}
  </div>;
}
