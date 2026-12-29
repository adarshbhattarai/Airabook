import React from 'react';
import { BookOpen, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';

/** The icon buttons at the end of a file's row. A disabled one keeps its place so the columns stay aligned. */
export default function FileRowActions({ file, onCreateBook, onDelete }) {
  const canCreateBook = ['PDF', 'MARKDOWN'].includes(file.documentType);
  return <div className="flex items-center justify-end">
    <Button type="button" size="icon" variant="ghost" className="text-muted-foreground" disabled={!canCreateBook} title={canCreateBook ? 'Create or add to a book' : 'Book creation is unavailable for this format'} aria-label={`Create book from ${file.name}`} onClick={onCreateBook}><BookOpen className="h-4 w-4" /></Button>
    <Button type="button" size="icon" variant="ghost" className="text-muted-foreground hover:text-destructive" disabled={file.canDelete === false} title={file.canDelete === false ? 'You do not have permission to delete this file' : 'Delete file'} aria-label={`Delete ${file.name}`} onClick={onDelete}><Trash2 className="h-4 w-4" /></Button>
  </div>;
}
