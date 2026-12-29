import React from 'react';
import { UploadCloud } from 'lucide-react';
import FileUploadControl from '@/components/files/FileUploadControl';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, dialogCardClass } from '@/components/ui/dialog';

export default function MediaPickerDialog({
  open,
  onOpenChange,
  inline,
  tab,
  onSelectUpload,
  onSelectLibrary,
  canUploadMedia,
  accountId,
  attachDisabled,
  onAttachFiles,
  onChooseFiles,
  albums,
  selectedAlbumId,
  onSelectAlbum,
  albumMedia,
  loadingAlbums,
  selectedAssets,
  onToggleAsset,
  onClearSelection,
  onAddSelected,
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={`${dialogCardClass} media-picker-dialog max-w-4xl`}>
        <DialogHeader className="mb-4">
          <DialogTitle>{inline ? 'Insert Media' : 'Add Media'}</DialogTitle>
          <DialogDescription>
            {inline
              ? 'Upload from your computer or select from your asset library to insert inside the page text.'
              : 'Upload from your computer or select from your asset library to add to this page without changing its text.'} Select up to 5 media items at a time.
          </DialogDescription>
        </DialogHeader>

        <div className="flex gap-2 mb-4">
          <Button
            variant={tab === 'upload' ? 'appPrimary' : 'outline'}
            onClick={onSelectUpload}
            className="media-picker-tab-btn flex-1 max-sm:h-auto max-sm:min-h-control max-sm:py-1.5"
            disabled={!canUploadMedia}
          >
            Upload from computer
          </Button>
          <Button
            variant={tab === 'library' ? 'appPrimary' : 'outline'}
            onClick={onSelectLibrary}
            className="media-picker-tab-btn flex-1 max-sm:h-auto max-sm:min-h-control max-sm:py-1.5"
          >
            Choose from asset registry
          </Button>
        </div>

        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-card border border-border bg-muted px-3 py-2">
          <div><p className="text-sm font-medium text-foreground">Page files</p><p className="text-xs text-muted-foreground">Documents are saved with this page and in My files.</p></div>
          <FileUploadControl
            accountId={accountId}
            scope="page"
            label="Attach file"
            allowRemoveReady={false}
            disabled={attachDisabled}
            onChange={onAttachFiles}
          />
        </div>
        {tab === 'upload' ? (
          <div
            className="media-picker-upload-dropzone cursor-pointer rounded-card border border-dashed border-input p-6 bg-muted text-center text-sm text-foreground"
            onClick={onChooseFiles}
          >
            <UploadCloud className="h-10 w-10 mx-auto mb-3 text-muted-foreground" />
            <p className="font-semibold">Select files to upload</p>
            <p className="text-xs text-muted-foreground">Select up to 5 images or videos at a time</p>
            <div className="mt-4">
              <Button className="media-picker-upload-btn" variant="appPrimary" onClick={(e) => {
                e.stopPropagation();
                onChooseFiles();
              }}>
                Choose files
              </Button>
            </div>
          </div>
        ) : (
          <div className="grid gap-4 lg:grid-cols-[220px,1fr]">
            <div className="media-picker-album-list space-y-2 max-h-[420px] overflow-y-auto pr-1">
              {albums.length === 0 ? (
                <div className="text-sm text-muted-foreground bg-muted border border-border rounded-md p-3">
                  No asset albums yet. Create one from the Asset Registry page.
                </div>
              ) : (
                albums.map((album) => (
                  <button
                    key={album.id}
                    className={`w-full text-left px-3 py-2 rounded-control border transition-colors ${selectedAlbumId === album.id
                      ? 'border-input bg-selected'
                      : 'border-transparent hover:bg-accent'
                      }`}
                    onClick={() => onSelectAlbum(album.id)}
                  >
                    <div className="font-semibold text-sm">{album.name || 'Untitled album'}</div>
                    <div className="text-xs text-muted-foreground">{album.mediaCount || 0} assets</div>
                  </button>
                ))
              )}
            </div>

            <div className="media-picker-library-pane border border-border rounded-card p-4 min-h-[260px] max-h-[400px] overflow-y-auto bg-card">
              {loadingAlbums ? (
                <div className="flex items-center justify-center h-full text-sm text-muted-foreground">Loading assets...</div>
              ) : !selectedAlbumId ? (
                <div className="text-sm text-muted-foreground">Select an album to view its assets.</div>
              ) : albumMedia.length === 0 ? (
                <div className="text-sm text-muted-foreground">No assets found in this album.</div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                  {albumMedia.map((asset) => {
                    const isSelected = selectedAssets.some(a => (a.storagePath || a.url) === (asset.storagePath || asset.url));
                    return (
                      <button
                        key={`${asset.storagePath || asset.url}`}
                        className={`relative rounded-lg overflow-hidden border-2 group transition-all ${isSelected
                          ? 'border-foreground'
                          : 'border-transparent hover:border-input'
                          }`}
                        onClick={() => onToggleAsset(asset)}
                      >
                        {asset.type === 'image' ? (
                          <img src={asset.url} alt={asset.name} className="h-24 w-full object-cover" />
                        ) : (
                          <video src={asset.url} className="h-24 w-full object-cover" />
                        )}
                        <div className={`absolute inset-0 transition-opacity flex items-center justify-center ${isSelected ? 'bg-black/40' : 'bg-black/30 opacity-0 group-hover:opacity-100'
                          }`}>
                          {isSelected ? (
                            <div className="rounded-full bg-black/70 p-1">
                              <svg className="h-5 w-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                              </svg>
                            </div>
                          ) : (
                            <span className="text-xs font-semibold text-white">Select</span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {selectedAssets.length > 0 && (
              <div className="mt-4 flex justify-end gap-2">
                <Button
                  variant="outline"
                  onClick={onClearSelection}
                  size="sm"
                >
                  Clear Selection
                </Button>
                <Button
                  variant="appPrimary"
                  onClick={onAddSelected}
                  size="sm"
                >
                  Add ({selectedAssets.length})
                </Button>
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
