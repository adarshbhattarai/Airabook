import { useState } from 'react';
import { getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import { useToast } from '@/components/ui/use-toast';
import { useAuth } from '@/context/AuthContext';
import { storage } from '@/lib/firebase';
import { ensureStorageUploadAuth, getStorageUploadDebugContext, logStorageUploadFailure } from '@/lib/storageUpload';

/** Uploads chosen photos and videos into an album and adds them to the page. The server files them in Firestore. */
export default function useAlbumUpload({ bookId, canUploadMedia, permissionHint, resolveUploadOwner, setAlbum }) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [uploading, setUploading] = useState(false);

  const handleUpload = async (file) => {
    if (!file || !user || !canUploadMedia) return;

    setUploading(true);
    const mediaType = file.type.startsWith('video') ? 'video' : 'image';
    const uniqueFileName = `${Date.now()}_${file.name}`;
    const authTrace = await resolveUploadOwner();
    const storageOwnerUid = authTrace.storageOwnerUid || user.uid;
    // Construct path to match mediaProcessor expectation: {userId}/{bookId}/{chapterId}/{pageId}/media/{type}/{filename}
    // For albums, we use albumId as bookId, and '_album_' as placeholders for chapter/page
    const storagePath = `${storageOwnerUid}/${bookId}/_album_/_album_/media/${mediaType}/${uniqueFileName}`;
    const storageRef = ref(storage, storagePath);

    // Add custom metadata for original name
    const metadata = {
      customMetadata: {
        originalName: file.name,
        albumId: bookId
      }
    };

    try {
      await ensureStorageUploadAuth({
        storagePath,
        uploadSource: 'album_detail_media',
      });
    } catch (error) {
      logStorageUploadFailure({
        error,
        storagePath,
        file,
        uploadSource: 'album_detail_media',
        userUid: user?.uid || '',
        extra: {
          albumId: bookId,
          authTrace,
          ...(await getStorageUploadDebugContext()),
        },
      });
      console.error('Upload error:', error);
      toast({ title: 'Upload Error', description: error.message, variant: 'destructive' });
      setUploading(false);
      return;
    }

    const uploadTask = uploadBytesResumable(storageRef, file, metadata);

    uploadTask.on('state_changed',
      null,
      async (error) => {
        logStorageUploadFailure({
          error,
          storagePath,
          file,
          uploadSource: 'album_detail_media',
          userUid: user?.uid || '',
          extra: {
            albumId: bookId,
            authTrace,
            ...(await getStorageUploadDebugContext()),
          },
        });
        console.error('Upload error:', error);
        toast({ title: 'Upload Error', description: error.message, variant: 'destructive' });
        setUploading(false);
      },
      () => {
        getDownloadURL(uploadTask.snapshot.ref).then(async (downloadURL) => {
          const newMediaItem = {
            url: downloadURL,
            storagePath,
            type: mediaType,
            name: file.name,
            uploadedAt: new Date().toISOString(),
          };

          // NOTE: We do NOT update Firestore here anymore.
          // The 'onMediaUpload' Cloud Function in mediaProcessor.js will handle:
          // 1. Updating the album document
          // 2. Updating user's accessible albums
          // 3. Tracking storage usage

          try {
            // Update local state for immediate UI feedback
            setAlbum(prev => {
              if (!prev) return prev;
              const updated = { ...prev };
              if (mediaType === 'video') {
                updated.videos = [...(updated.videos || []), newMediaItem];
              } else {
                updated.images = [...(updated.images || []), newMediaItem];
              }
              updated.mediaCount = (updated.mediaCount || 0) + 1;
              return updated;
            });

            toast({ title: 'Upload Success', description: `"${file.name}" uploaded.` });
          } catch (error) {
            console.error('Local state update error:', error);
          } finally {
            setUploading(false);
          }
        });
      }
    );
  };

  const handleFileSelect = (event) => {
    const files = Array.from(event.target.files || []);
    if (files.length === 0) return;
    if (!canUploadMedia) {
      toast({
        title: 'Permission required',
        description: permissionHint || 'You do not have permission to upload media to this asset.',
        variant: 'destructive',
      });
      event.target.value = '';
      return;
    }
    files.forEach(file => handleUpload(file));
    // Reset input
    event.target.value = '';
  };

  return { uploading, handleFileSelect };
}
