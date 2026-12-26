import React from 'react';
import { Play, Trash2 } from 'lucide-react';

/** One section of an album: its photos or its videos. Older items without a storage path cannot be deleted. */
const MediaGrid = ({ type, items, onOpen, onDelete }) => {
  const isVideo = type === 'video';
  const noun = isVideo ? 'Video' : 'Image';
  const onError = (e, item) => {
    console.error(`Failed to load ${type}:`, item.url);
    e.target.style.display = 'none';
  };

  return (
    <section className="mb-8">
      <h2 className="mb-3 text-section text-foreground">{noun}s</h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
        {items.map((item, index) => (
          <div key={item.key} className="group relative aspect-square overflow-hidden rounded-lg bg-muted">
            <button
              type="button"
              aria-label={`View ${noun.toLowerCase()} ${index + 1}`}
              onClick={() => onOpen(item)}
              className="group/open absolute inset-0 rounded-lg focus-visible:outline-none"
            >
              {isVideo ? (
                <>
                  <video src={item.url} preload="metadata" className="h-full w-full object-cover" onError={(e) => onError(e, item)} />
                  <span className="absolute bottom-2 left-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/70 text-white"><Play aria-hidden="true" className="h-3.5 w-3.5 fill-current" /></span>
                </>
              ) : (
                <img src={item.url} alt={`${noun} ${index + 1}`} className="h-full w-full object-cover" onError={(e) => onError(e, item)} />
              )}
              <span aria-hidden="true" className="absolute inset-0 rounded-lg transition-colors group-focus-visible/open:ring-2 group-focus-visible/open:ring-inset group-focus-visible/open:ring-ring group-hover:bg-black/15" />
            </button>
            {item.storagePath && (
              <button
                type="button"
                aria-label={`Delete ${noun.toLowerCase()} ${index + 1}`}
                onClick={() => onDelete(item)}
                className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-control bg-black/70 text-white opacity-0 transition-opacity hover:bg-red-600 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white group-focus-within:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100"
              >
                <Trash2 aria-hidden="true" className="h-4 w-4" />
              </button>
            )}
          </div>
        ))}
      </div>
    </section>
  );
};

export default MediaGrid;
