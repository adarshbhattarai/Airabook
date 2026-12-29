import React from 'react';
import { FileText, X } from 'lucide-react';

export default function AttachedFiles({
  files,
  removingId,
  onRemove,
}) {
  return (
    <div className="writing-page-attachments mb-4 flex flex-wrap gap-2" aria-label="Attached files">
      {files.map((file) => (
        <span key={file.id} className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-muted px-2.5 py-1.5 text-xs text-foreground">
          <FileText className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          <span className="max-w-52 truncate" title={file.name}>{file.name}</span>
          <button
            type="button"
            aria-label={`Remove ${file.name} from this page`}
            title="Remove from this page"
            disabled={removingId === file.id}
            onClick={() => void onRemove(file)}
            className="rounded p-0.5 hover:bg-accent disabled:opacity-50"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </span>
      ))}
    </div>
  );
}
