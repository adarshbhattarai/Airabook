import React, { useState } from 'react';
import { getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import { httpsCallable } from 'firebase/functions';
import { Loader2 } from 'lucide-react';
import CoverPicker from '@/components/assets/CoverPicker';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, dialogCardClass } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/components/ui/use-toast';
import { useAuth } from '@/context/AuthContext';
import { convertToEmulatorURL } from '@/lib/emulatorUrl';
import { auth, functions, storage } from '@/lib/firebase';
import { getStorageUploadDebugContext, logStorageUploadFailure } from '@/lib/storageUpload';

/** Renames an album or changes its cover. Mounted each time it opens, so it starts from the saved values. */
const EditAlbumDialog = ({ bookId, album, resolveUploadOwner, onClose, onSaved }) => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [editingName, setEditingName] = useState(album.name || '');
  const [editingCover, setEditingCover] = useState(null);
  const [coverPreview, setCoverPreview] = useState(convertToEmulatorURL(album.coverImage));
  const [updating, setUpdating] = useState(false);

  const handleUpdateAlbum = async (e) => {
    e.preventDefault();
    if (!editingName.trim()) return;

    setUpdating(true);
    let coverUploadPath = '';
    let coverAuthTrace = null;
    try {
      // Undefined leaves the saved cover alone. The server may have chosen one since this page loaded.
      let newCoverImage;

      // Upload new cover if selected
      if (editingCover) {
        await auth.currentUser?.getIdToken(true);
        coverAuthTrace = await resolveUploadOwner();
        const storageOwnerUid = coverAuthTrace.storageOwnerUid || user.uid;
        coverUploadPath = `${storageOwnerUid}/albums/${bookId}/cover_${Date.now()}_${editingCover.name}`;
        const storageRef = ref(storage, coverUploadPath);
        const uploadTask = await uploadBytesResumable(storageRef, editingCover);
        newCoverImage = await getDownloadURL(uploadTask.ref);
      } else if (album.coverImage && !coverPreview) {
        newCoverImage = null;
      }

      const updateAlbumFn = httpsCallable(functions, 'updateAlbum');
      const coverChanged = newCoverImage !== undefined;
      const { data } = await updateAlbumFn({ albumId: bookId, name: editingName, ...(coverChanged && { newCoverImage }) });
      // Only a server that keeps photos which are also the cover knows `newCoverImage` and reports it as saved.
      const coverSaved = coverChanged && data?.coverImage !== undefined;

      onSaved({ name: editingName, ...(coverSaved && { coverImage: newCoverImage }) });
      if (coverChanged && !coverSaved) {
        toast({ title: 'Cover not changed', description: 'The name was saved, but the cover could not be changed. Please try again later.', variant: 'destructive' });
      } else {
        toast({ title: 'Success', description: 'Asset updated successfully.' });
      }
      onClose();
    } catch (error) {
      if (editingCover && coverUploadPath) {
        logStorageUploadFailure({
          error,
          storagePath: coverUploadPath,
          file: editingCover,
          uploadSource: 'album_detail_cover',
          userUid: user?.uid || '',
          extra: {
            albumId: bookId,
            authTrace: coverAuthTrace,
            ...(await getStorageUploadDebugContext()),
          },
        });
      }
      console.error('Update failed:', error);
      toast({ title: 'Error', description: error.message || 'Failed to update asset.', variant: 'destructive' });
    } finally {
      setUpdating(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className={`${dialogCardClass} max-w-md`}>
        <DialogHeader className="!text-left">
          <DialogTitle>Edit Assets</DialogTitle>
          <DialogDescription>Update asset details and cover image.</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleUpdateAlbum} className="mt-5 space-y-5">
          <div className="space-y-2">
            <Label htmlFor="album-name">Asset Name</Label>
            <Input
              id="album-name"
              value={editingName}
              onChange={(e) => setEditingName(e.target.value)}
              placeholder="Enter asset name"
              required
            />
          </div>

          <CoverPicker preview={coverPreview} onChange={(file, preview) => { setEditingCover(file); setCoverPreview(preview); }} />

          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="appPrimary" disabled={updating || !editingName.trim()}>
              {updating ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Saving...
                </>
              ) : (
                'Save Changes'
              )}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default EditAlbumDialog;
