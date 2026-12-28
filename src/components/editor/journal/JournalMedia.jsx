import React from 'react';
import { ImagePlus, Plus, Video, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export const MAX_JOURNAL_MEDIA = 5;

/** The photos and videos of a baby journal page: equal squares while writing, a large first one while reading. */
export default function JournalMedia({ items, readOnly, uploading, onAdd, onOpen, onRemove }) {
  const left = MAX_JOURNAL_MEDIA - items.length;

  if (items.length === 0) {
    if (readOnly) return null;
    return (
      <button type="button" className="journal-add-row" onClick={onAdd} disabled={uploading}>
        <ImagePlus aria-hidden="true" className="h-5 w-5 shrink-0 text-muted-foreground" />
        <span className="flex-1 font-medium">{uploading ? 'Uploading...' : 'Add photos or videos'}</span>
        <span className="text-small text-muted-foreground">Up to {MAX_JOURNAL_MEDIA}</span>
      </button>
    );
  }

  return (
    <div className={cn('journal-media', readOnly && 'journal-media-reading')}>
      {items.map((item, index) => {
        const kind = item.type === 'video' ? 'video' : 'photo';
        return (
          <div key={item.storagePath || item.url || index} className="journal-media-item group/media">
            <button type="button" className="h-full w-full" aria-label={`Enlarge ${kind} ${index + 1}`} onClick={() => onOpen?.(index)}>
              {kind === 'video' ? (
                <>
                  <video src={item.url} className="h-full w-full object-cover" muted playsInline preload="metadata" />
                  <span className="absolute bottom-2 left-2 rounded-full bg-black/65 p-1.5 text-white"><Video aria-hidden="true" className="h-3.5 w-3.5" /></span>
                </>
              ) : (
                <img src={item.url} alt={item.name || `Photo ${index + 1}`} className="h-full w-full object-cover" />
              )}
            </button>
            {!readOnly && (
              <Button type="button" variant="secondary" size="icon" className="journal-media-remove" aria-label={`Remove ${kind} ${index + 1}`} title="Remove" onClick={() => onRemove?.(item)}>
                <X aria-hidden="true" className="h-4 w-4" />
              </Button>
            )}
          </div>
        );
      })}
      {!readOnly && left > 0 && (
        <button type="button" className="journal-add-tile text-control" onClick={onAdd} disabled={uploading}>
          <Plus aria-hidden="true" className="h-5 w-5" />
          {uploading ? 'Uploading...' : `Add ${left} more`}
        </button>
      )}
    </div>
  );
}
