import React from 'react';
import { Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function AttachedMedia({
  items,
  readOnly,
  onOpen,
  onDelete,
}) {
  return (
    <div className="writing-page-attachments mb-4">
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-medium text-muted-foreground">Attached Media</span>
        <span className="text-xs text-muted-foreground">{items.length} item(s)</span>
      </div>
      <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-5 gap-2">
        {items.map((media, idx) => (
          <div
            key={media.storagePath || idx}
            className="relative group aspect-square bg-muted rounded-md overflow-hidden cursor-pointer"
            onClick={() => onOpen(idx)}
          >
            {media.type === 'video' ? (
              <video src={media.url} className="w-full h-full object-cover" />
            ) : (
              <img src={media.url} alt={media.name} className="w-full h-full object-cover" />
            )}

            <div className="absolute inset-0 bg-black/35 opacity-0 group-hover:opacity-100 transition-opacity flex justify-center items-center text-white text-xs font-medium">
              <span>Click to view</span>
            </div>

            {!readOnly && (
              <div className="absolute top-1 right-1 opacity-0 group-hover:opacity-100 transition-opacity">
                <Button
                  variant="destructive"
                  size="icon"
                  className="h-6 w-6"
                  onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); }}
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete(media);
                  }}
                >
                  <Trash2 className="h-3 w-3" />
                </Button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
