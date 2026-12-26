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
import { auth, functions, storage } from '@/lib/firebase';
import { ensureStorageUploadAuth, getStorageUploadDebugContext, logStorageUploadFailure } from '@/lib/storageUpload';

/** Creates a custom album with an optional cover. `onLimitReached` is set when the plan allows no more albums. */
const CreateAlbumDialog = ({ open, onOpenChange, isFreeTier, customAlbumCount, albumLimit, onLimitReached, onCreated }) => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [newAlbumName, setNewAlbumName] = useState('');
  const [newAlbumCover, setNewAlbumCover] = useState(null);
  const [newCoverPreview, setNewCoverPreview] = useState(null);
  const [isCreating, setIsCreating] = useState(false);

  const handleCreateAlbum = async (e) => {
    e.preventDefault();
    if (!newAlbumName.trim()) return;
    if (!user?.uid) {
      toast({
        title: 'Sign-in required',
        description: 'Please sign in again before creating an asset.',
        variant: 'destructive',
      });
      return;
    }
    if (onLimitReached) {
      onLimitReached();
      return;
    }

    setIsCreating(true);
    try {
      let coverImageUrl = null;

      // Upload cover if selected
      if (newAlbumCover) {
        await auth.currentUser?.getIdToken(true);
        // Use a generic covers folder or temp folder since we don't have album ID yet
        // Or just use the user's root covers folder
        const storagePath = `${user.uid}/covers/${Date.now()}_${newAlbumCover.name}`;
        const storageRef = ref(storage, storagePath);
        try {
          await ensureStorageUploadAuth({
            storagePath,
            uploadSource: 'create_album_cover',
          });
          const uploadTask = await uploadBytesResumable(storageRef, newAlbumCover);
          coverImageUrl = await getDownloadURL(uploadTask.ref);
        } catch (error) {
          logStorageUploadFailure({
            error,
            storagePath,
            file: newAlbumCover,
            uploadSource: 'create_album_cover',
            userUid: user?.uid || '',
            extra: await getStorageUploadDebugContext(),
          });
          throw error;
        }
      }

      const createAlbumFn = httpsCallable(functions, 'createAlbum');
      const result = await createAlbumFn({
        name: newAlbumName,
        coverImage: coverImageUrl
      });

      const newAlbum = result.data.album;
      onCreated(newAlbum);

      toast({
        title: 'Success',
        description: `Asset "${newAlbum.name}" created successfully.`,
      });

      onOpenChange(false);
      setNewAlbumName('');
      setNewAlbumCover(null);
      setNewCoverPreview(null);
    } catch (error) {
      console.error('Error creating album:', error);
      console.error('Create album cover upload context:', {
        userUid: user?.uid || null,
        authUid: auth.currentUser?.uid || null,
        bucket: storage.app.options.storageBucket || null,
      });
      const isQuotaError = error?.code === 'functions/resource-exhausted'
        || error?.code === 'resource-exhausted'
        || error?.message?.toLowerCase()?.includes('resource-exhausted');
      toast({
        title: isQuotaError ? 'Asset limit reached' : 'Error',
        description: isQuotaError
          ? `Free tier allows up to ${albumLimit} custom asset albums. Delete one or upgrade your plan.`
          : (error.message || 'Failed to create asset.'),
        variant: 'destructive',
      });
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={`${dialogCardClass} max-w-md`}>
        <DialogHeader className="!text-left">
          <DialogTitle>Create new asset</DialogTitle>
          <DialogDescription>
            Create a folder to organize your photos and videos.
          </DialogDescription>
          {isFreeTier && (
            <p className="text-small text-muted-foreground">
              Free tier limit: {customAlbumCount}/{albumLimit} custom asset albums.
            </p>
          )}
        </DialogHeader>

        <form onSubmit={handleCreateAlbum} className="mt-5">
          <div className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="new-album-name">Asset Name</Label>
              <Input
                id="new-album-name"
                placeholder="e.g. Summer Vacation 2024"
                value={newAlbumName}
                onChange={(e) => setNewAlbumName(e.target.value)}
              />
            </div>

            <CoverPicker preview={newCoverPreview} onChange={(file, preview) => { setNewAlbumCover(file); setNewCoverPreview(preview); }} />
          </div>
          <div className="mt-6 flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isCreating}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="appPrimary"
              disabled={isCreating || !newAlbumName.trim()}
            >
              {isCreating ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Creating...
                </>
              ) : (
                'Create Asset'
              )}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default CreateAlbumDialog;
