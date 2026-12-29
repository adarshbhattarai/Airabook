import React from 'react';
import { Loader2 } from 'lucide-react';
import { describeKeepReason } from '@/services/bookDeletionService';

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

/** Lists what deleting a book removes, and which My files entries stay. */
const BookDeletePreview = ({ preview, loading }) => {
  if (loading) {
    return (
      <div data-testid="book-delete-preview-loading" className="flex items-center gap-2 pt-4 text-control text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> Checking what will be deleted...
      </div>
    );
  }

  const media = preview?.media;
  const files = preview?.files;
  const deleted = (files || []).filter((file) => file.action === 'DELETE');
  const kept = (files || []).filter((file) => file.action === 'KEEP');
  const mediaLine = media
    ? (media.images + media.videos > 0
      ? `${plural(media.images, 'photo')} and ${plural(media.videos, 'video')} in its Assets Registry album`
      : 'Its Assets Registry album (it has no media)')
    : 'Its album and media in the Assets Registry';

  return (
    <div data-testid="book-delete-preview" className="mt-4 text-left text-control text-muted-foreground">
      <p className="font-medium text-foreground">This permanently deletes:</p>
      <ul className="mt-2 list-disc space-y-1 pl-5">
        <li>All its chapters and pages</li>
        <li data-testid="book-delete-preview-media">{mediaLine}</li>
        <li>Video clips made for its pages</li>
        {files === null && (
          <li data-testid="book-delete-preview-files-unknown">
            The file in My files it was imported from, unless another book or chat still uses it
          </li>
        )}
        {deleted.map((file) => (
          <li key={file.fileId} data-testid="book-delete-preview-file-deleted">
            <span className="font-medium">{file.name || 'A file in another workspace'}</span> from My files, with its search index
          </li>
        ))}
      </ul>
      {kept.length > 0 && (
        <>
          <p className="mt-3 font-medium text-foreground">Stays in My files:</p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {kept.map((file) => (
              <li key={file.fileId} data-testid="book-delete-preview-file-kept">
                <span className="font-medium">{file.name || 'A file in another workspace'}</span>, because {describeKeepReason(file.reason)}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
};

export default BookDeletePreview;
