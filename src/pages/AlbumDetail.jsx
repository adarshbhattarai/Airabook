import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, Image as ImageIcon, Video, Loader2, Trash2, UploadCloud, Edit, X, ChevronLeft, ChevronRight } from 'lucide-react';
import { Helmet } from 'react-helmet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/components/ui/use-toast';
import { useAuth } from '@/context/AuthContext';
import { doc, getDoc, updateDoc, arrayUnion } from 'firebase/firestore';
import { auth, firestore, storage } from '@/lib/firebase';
import { albumMedia } from '@/lib/albumMedia';
import { ref, uploadBytesResumable, getDownloadURL } from 'firebase/storage';
import { httpsCallable } from 'firebase/functions';
import { functions } from '@/lib/firebase';
import {
  ensureStorageUploadAuth,
  getStorageUploadDebugContext,
  logStorageUploadFailure,
  resolveStorageUploadAuthorization,
} from '@/lib/storageUpload';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';

/**
 * Convert storage URL to emulator format if running in emulator mode
 */
const convertToEmulatorURL = (url) => {
  if (!url) return url;

  const useEmulator = import.meta.env.VITE_USE_EMULATOR === 'true';

  if (!useEmulator) {
    return url; // Return as-is if not in emulator mode
  }

  // Check if URL is already in emulator format
  if (url.includes('127.0.0.1:9199') || url.includes('localhost:9199')) {
    return url;
  }

  // Check if URL is a production storage URL
  if (url.includes('storage.googleapis.com')) {
    try {
      // Parse the URL
      // Format: https://storage.googleapis.com/{bucket}/{storagePath}
      const urlObj = new URL(url);
      const pathParts = urlObj.pathname.split('/').filter(p => p);

      if (pathParts.length >= 1) {
        const bucket = pathParts[0];
        const storagePath = pathParts.slice(1).join('/');

        // Convert bucket name from .appspot.com to .firebasestorage.app if needed
        let emulatorBucket = bucket;
        if (bucket.endsWith('.appspot.com')) {
          emulatorBucket = bucket.replace('.appspot.com', '.firebasestorage.app');
        }

        // URL encode the storage path (each segment needs to be encoded separately for proper emulator format)
        // The emulator expects: /o/{encodedPath} where encodedPath has %2F for slashes
        const encodedPath = encodeURIComponent(storagePath);

        // Generate emulator URL format: http://127.0.0.1:9199/v0/b/{bucket}/o/{encodedPath}?alt=media&token={token}
        const token = urlObj.searchParams.get('token') || 'emulator-token';
        const emulatorURL = `http://127.0.0.1:9199/v0/b/${emulatorBucket}/o/${encodedPath}?alt=media&token=${token}`;

        console.log('Converted URL:', { original: url, emulator: emulatorURL });
        return emulatorURL;
      }
    } catch (error) {
      console.error('Error converting URL to emulator format:', error, url);
      return url; // Return original if conversion fails
    }
  }

  // If URL doesn't match known patterns, return as-is
  return url;
};

const AlbumDetail = () => {
  const { bookId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { toast } = useToast();

  console.log('AlbumDetail component rendered');
  console.log('bookId from params:', bookId);
  console.log('user:', user);

  const [album, setAlbum] = useState(null);
  const [loading, setLoading] = useState(true);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewKey, setPreviewKey] = useState('');
  const [mediaToDelete, setMediaToDelete] = useState(null);
  const [loadFailed, setLoadFailed] = useState(false);
  // The grid and the preview share this list, and every action names its item, never its position.
  const allMedia = useMemo(() => albumMedia(album, convertToEmulatorURL), [album]);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [confirmingAlbumDelete, setConfirmingAlbumDelete] = useState(false);
  const [deletingMedia, setDeletingMedia] = useState(false);
  const [deletingAlbum, setDeletingAlbum] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editingName, setEditingName] = useState('');
  const [editingCover, setEditingCover] = useState(null);
  const [coverPreview, setCoverPreview] = useState(null);
  const [updating, setUpdating] = useState(false);
  const [canUploadMedia, setCanUploadMedia] = useState(false);
  const [canEditAlbum, setCanEditAlbum] = useState(false);
  const [canDeleteAlbumAssets, setCanDeleteAlbumAssets] = useState(false);
  const [permissionHint, setPermissionHint] = useState('');
  const [hasBook, setHasBook] = useState(false);
  const fileInputRef = useRef(null);
  const coverInputRef = useRef(null);

  useEffect(() => {
    const fetchAlbum = async () => {
      if (!bookId) {
        console.error('No bookId provided');
        toast({
          title: 'Error',
          description: 'Album ID is missing.',
          variant: 'destructive',
        });
        navigate('/media');
        return;
      }

      if (!user) {
        console.error('User not authenticated');
        toast({
          title: 'Error',
          description: 'You must be logged in to view albums.',
          variant: 'destructive',
        });
        navigate('/media');
        return;
      }

      console.log('Fetching album for bookId:', bookId);
      console.log('User ID:', user.uid);

      try {
        setLoading(true);
        setLoadFailed(false);
        // Query single album document
        const albumRef = doc(firestore, 'albums', bookId);
        console.log('Album reference:', albumRef.path);

        const albumSnap = await getDoc(albumRef);
        console.log('Album snapshot exists:', albumSnap.exists());
        console.log('Album snapshot data:', albumSnap.data());

        if (!albumSnap.exists()) {
          console.error('Album document does not exist for bookId:', bookId);
          toast({
            title: 'Error',
            description: `Album not found for ID: ${bookId}. The album may not exist yet.`,
            variant: 'destructive',
          });
          setLoadFailed(true);
          return;
        }

        const albumData = { id: albumSnap.id, ...albumSnap.data() };
        setAlbum(albumData);
        setEditingName(albumData.name || '');
        setCoverPreview(convertToEmulatorURL(albumData.coverImage));

        const albumOwnerId = albumData?.accessPermission?.ownerId || '';
        const isAlbumOwner = !!user?.uid && albumOwnerId === user.uid;
        let linkedToBook = false;
        let canManageBookMedia = false;
        try {
          const bookSnap = await getDoc(doc(firestore, 'books', bookId));
          if (bookSnap.exists()) {
            linkedToBook = true;
            const bookData = bookSnap.data() || {};
            const isOwner = bookData.ownerId === user.uid || bookData.members?.[user.uid] === 'Owner';
            const isCoAuthor = bookData.members?.[user.uid] === 'Co-author';
            const coAuthorCanManage = !!bookData.memberPermissions?.[user.uid]?.canManageMedia;
            canManageBookMedia = isOwner || (isCoAuthor && coAuthorCanManage);
          }
        } catch (permErr) {
          console.warn('Failed to resolve book permissions for album upload:', permErr);
        }

        setHasBook(linkedToBook);
        const uploadAllowed = linkedToBook ? canManageBookMedia : isAlbumOwner;
        const editAllowed = isAlbumOwner;
        const deleteAllowed = !linkedToBook && isAlbumOwner;

        setCanUploadMedia(uploadAllowed);
        setCanEditAlbum(editAllowed);
        setCanDeleteAlbumAssets(deleteAllowed);

        if (!uploadAllowed) {
          setPermissionHint(
            linkedToBook
              ? 'You need owner access or co-author media permission to upload here.'
              : 'Only the album owner can upload media to this asset.'
          );
        } else if (linkedToBook) {
          setPermissionHint('This album is linked to a book. Delete the book to remove this album.');
        } else if (!deleteAllowed) {
          setPermissionHint('Only the album owner can delete this asset.');
        } else {
          setPermissionHint('');
        }

        console.log('Album data:', albumData);
        console.log('Images array:', albumData.images);
        console.log('Videos array:', albumData.videos);

      } catch (error) {
        setLoadFailed(true);
        console.error('Error fetching album:', error);
        console.error('Error details:', {
          code: error.code,
          message: error.message,
          bookId: bookId,
        });
        toast({
          title: 'Error',
          description: `Failed to load album: ${error.message || 'Unknown error'}`,
          variant: 'destructive',
        });
      } finally {
        setLoading(false);
      }
    };

    fetchAlbum();
  }, [bookId, navigate, toast, user]);

  const openPreview = (item) => {
    setPreviewKey(item.key);
    setPreviewOpen(true);
  };

  const closePreview = () => setPreviewOpen(false);
  const requestDelete = (item) => {
    setMediaToDelete(item);
    setConfirmingDelete(true);
  };
  const cancelDelete = () => setConfirmingDelete(false);
  const requestAlbumDelete = () => setConfirmingAlbumDelete(true);
  const cancelAlbumDelete = () => setConfirmingAlbumDelete(false);

  const handleDelete = async () => {
    const item = mediaToDelete;
    if (!item || !item.storagePath) {
      toast({ title: 'Delete failed', description: 'Missing media reference.', variant: 'destructive' });
      setConfirmingDelete(false);
      return;
    }

    try {
      setDeletingMedia(true);
      const call = httpsCallable(functions, 'deleteMediaAsset');
      await call({ storagePath: item.storagePath, bookId });
      toast({ title: 'Media deleted' });
      setConfirmingDelete(false);
      setPreviewOpen(false);

      // Optimistic UI update:
      // The Storage delete will trigger `onMediaDelete`, which updates Firestore async.
      // If we re-fetch immediately, we can race the trigger and show stale data.
      const deletedStoragePath = item.storagePath;
      const deletedType = item.type;
      const deletedUrl = item.url;

      setAlbum((prev) => {
        if (!prev) return prev;

        const prevImages = prev.images || [];
        const prevVideos = prev.videos || [];

        const matchesStoragePath = (entry) => {
          if (!entry) return false;
          if (typeof entry === 'string') return false;
          return entry.storagePath === deletedStoragePath;
        };

        const nextImages = deletedType === 'image'
          ? prevImages.filter((e) => !matchesStoragePath(e))
          : prevImages;
        const nextVideos = deletedType === 'video'
          ? prevVideos.filter((e) => !matchesStoragePath(e))
          : prevVideos;

        const nextCount = (nextImages?.length || 0) + (nextVideos?.length || 0);

        // If we deleted the cover image, pick the next image (if any)
        let nextCover = prev.coverImage;
        if (deletedType === 'image' && prev.coverImage) {
          const prevCoverEmu = convertToEmulatorURL(prev.coverImage);
          if (prevCoverEmu === deletedUrl) {
            const first = nextImages?.[0];
            nextCover = first
              ? (typeof first === 'string' ? first : first.url)
              : null;
          }
        }

        return {
          ...prev,
          images: nextImages,
          videos: nextVideos,
          mediaCount: nextCount,
          coverImage: nextCover,
        };
      });
    } catch (err) {
      console.error('Delete media failed:', err);
      toast({ title: 'Delete failed', description: err?.message || 'Could not delete media.', variant: 'destructive' });
      setConfirmingDelete(false);
    } finally {
      setDeletingMedia(false);
    }
  };

  const handleDeleteAlbum = async () => {
    try {
      setDeletingAlbum(true);
      const call = httpsCallable(functions, 'deleteAlbumAssets');
      await call({ bookId });
      toast({ title: 'Assets deleted' });
      setConfirmingAlbumDelete(false);
      navigate('/media');
    } catch (err) {
      console.error('Delete assets failed:', err);
      toast({ title: 'Delete failed', description: err?.message || 'Could not delete assets.', variant: 'destructive' });
      setConfirmingAlbumDelete(false);
    } finally {
      setDeletingAlbum(false);
    }
  };

  // An album without a book belongs to its owner. Only a book album needs the book's owner looked up.
  const resolveUploadOwner = async () => (hasBook
    ? resolveStorageUploadAuthorization({ targetId: bookId, actorUid: user?.uid || '' })
    : { storageOwnerUid: album.accessPermission?.ownerId, targetKind: 'standalone_album' });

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

      setAlbum(prev => ({
        ...prev,
        name: editingName,
        ...(coverSaved && { coverImage: newCoverImage }),
      }));
      if (coverChanged && !coverSaved) {
        toast({ title: 'Cover not changed', description: 'The name was saved, but the cover could not be changed. Please try again later.', variant: 'destructive' });
      } else {
        toast({ title: 'Success', description: 'Asset updated successfully.' });
      }
      setEditModalOpen(false);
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

  const handleCoverSelect = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      setEditingCover(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setCoverPreview(reader.result);
      };
      reader.readAsDataURL(file);
    }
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
      (snapshot) => {
        // Optional: Handle progress
      },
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

  const previewIndex = allMedia.findIndex((item) => item.key === previewKey);
  const previewItem = allMedia[previewIndex] || null;

  const goPrev = () => {
    if (!previewItem) return;
    setPreviewKey(allMedia[(previewIndex - 1 + allMedia.length) % allMedia.length].key);
  };

  const goNext = () => {
    if (!previewItem) return;
    setPreviewKey(allMedia[(previewIndex + 1) % allMedia.length].key);
  };

  // Keyboard navigation for preview
  useEffect(() => {
    if (!previewOpen) return;
    const onKey = (e) => {
      if (e.key === 'ArrowLeft') goPrev();
      if (e.key === 'ArrowRight') goNext();
      if (e.key === 'Escape') closePreview();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [previewOpen, allMedia.length, previewIndex]);

  const images = allMedia.filter((item) => item.type === 'image');
  const videos = allMedia.filter((item) => item.type === 'video');
  const hasMedia = images.length > 0 || videos.length > 0;

  if (loadFailed && !loading) {
    return (
      <div className="text-center py-16">
        <ImageIcon className="h-16 w-16 mx-auto text-gray-400 mb-4" />
        <h1 className="text-2xl font-bold text-gray-700 mb-2">This album could not be opened</h1>
        <p className="text-gray-600 mb-6">It may have been deleted, or you may not have access to it.</p>
        <Button variant="appPrimary" onClick={() => navigate('/media')}>Back to assets</Button>
      </div>
    );
  }

  if (loading || !album) {
    return (
      <div className="flex justify-center items-center min-h-[60vh]">
        <Loader2 className="h-10 w-10 animate-spin text-app-iris" />
      </div>
    );
  }

  return (
    <div className="py-0 px-4 sm:px-6 lg:px-8">
      <Helmet>
        <title>{album.name || 'Assets'} - Media Gallery</title>
      </Helmet>

      <div className="w-full">
        {/* Header */}
        <div className="asset-detail-header -mx-4 mb-8 border-y border-border bg-card px-4 py-3 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,video/*"
            multiple
            className="hidden"
            onChange={handleFileSelect}
          />
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 flex items-center gap-3">
              <Button
                variant="appGhost"
                onClick={() => navigate('/media')}
                className="asset-header-btn asset-top-action-btn inline-flex items-center gap-2 h-8 rounded-pill px-4 text-xs font-semibold"
              >
                <ArrowLeft className="h-4 w-4" />
                Back to assets
              </Button>
              <h1 className="truncate max-w-[420px] text-lg font-semibold text-app-gray-900">
                {album.name || 'Asset'}
              </h1>
              <Button
                variant="appGhost"
                className="asset-header-btn asset-top-action-btn inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-pill p-0 text-xs font-semibold"
                onClick={() => {
                  setEditingName(album.name || '');
                  setCoverPreview(convertToEmulatorURL(album.coverImage));
                  setEditingCover(null);
                  setEditModalOpen(true);
                }}
                disabled={!canEditAlbum}
                title="Edit asset details"
                aria-label="Edit asset details"
              >
                <Edit className="h-3.5 w-3.5" />
              </Button>
            </div>
            <div className="flex flex-wrap items-center gap-2 sm:justify-end">
              <span className="mr-1 text-xs text-app-gray-600">
                {(album.mediaCount || 0) === 0
                  ? 'No media yet'
                  : `${album.mediaCount || 0} ${(album.mediaCount || 0) === 1 ? 'item' : 'items'}`}
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading || !canUploadMedia}
                className="asset-header-btn asset-top-action-btn h-8 rounded-pill px-4 text-xs font-semibold"
              >
                {uploading ? (
                  <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <UploadCloud className="mr-2 h-3.5 w-3.5" />
                )}
                {uploading ? 'Uploading...' : 'Upload media'}
              </Button>
              <Button
                variant="outline"
                onClick={requestAlbumDelete}
                disabled={deletingAlbum || !canDeleteAlbumAssets}
                className="asset-header-btn asset-top-action-btn asset-header-btn-danger h-8 rounded-pill px-4 text-xs font-semibold"
              >
                {deletingAlbum ? (
                  <>
                    <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
                    Deleting...
                  </>
                ) : (
                  'Delete assets'
                )}
              </Button>
              {permissionHint && (
                <span className="text-[11px] text-app-gray-500">
                  {permissionHint}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Media Grid */}
        {!hasMedia ? (
          <div className="text-center py-16">
            <ImageIcon className="h-16 w-16 mx-auto text-gray-400 mb-4" />
            <h3 className="text-2xl font-bold text-gray-700 mb-2">No Media Yet</h3>
            <p className="text-gray-600 mb-6">
              Upload media to see it here.
            </p>
            <Button
              variant="appPrimary"
              onClick={() => fileInputRef.current?.click()}
              disabled={!canUploadMedia}
              className="gap-2 h-10 rounded-xl px-5 text-sm font-semibold"
            >
              <UploadCloud className="h-4 w-4" />
              Upload media
            </Button>
          </div>
        ) : (
          <>
            {/* Images Section */}
            {images.length > 0 && (
              <div className="mb-8">
                <h2 className="text-2xl font-bold text-gray-800 mb-4">Images</h2>
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4"
                >
                  {images.map((item, index) => (
                    <motion.div
                      key={`image-${index}-${item.url}`}
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ duration: 0.3, delay: index * 0.05 }}
                      onClick={() => openPreview(item)}
                      className="relative aspect-square bg-gray-200 rounded-lg overflow-hidden cursor-pointer group hover:shadow-xl transition-all duration-300"
                    >
                      <img
                        src={item.url}
                        alt={`Image ${index + 1}`}
                        className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-300"
                        onError={(e) => {
                          console.error('Failed to load image:', item.url);
                          e.target.style.display = 'none';
                        }}
                      />
                      <div className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-all duration-300 flex items-center justify-center">
                        <div className="opacity-0 group-hover:opacity-100 transition-opacity text-white font-semibold">
                          View
                        </div>
                      </div>
                      {item.storagePath && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            requestDelete(item);
                          }}
                          className="absolute top-2 right-2 bg-black/60 text-white rounded-full p-2 opacity-0 group-hover:opacity-100 group-hover:bg-red-600 transition-all"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </motion.div>
                  ))}
                </motion.div>
              </div>
            )}

            {/* Videos Section */}
            {videos.length > 0 && (
              <div className="mb-8">
                <h2 className="text-2xl font-bold text-gray-800 mb-4">Videos</h2>
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4"
                >
                  {videos.map((item, index) => (
                    <motion.div
                      key={`video-${index}-${item.url}`}
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ duration: 0.3, delay: index * 0.05 }}
                      onClick={() => openPreview(item)}
                      className="relative aspect-square bg-gray-200 rounded-lg overflow-hidden cursor-pointer group hover:shadow-xl transition-all duration-300"
                    >
                      <video
                        src={item.url}
                        className="w-full h-full object-cover"
                        onError={(e) => {
                          console.error('Failed to load video:', item.url);
                          e.target.style.display = 'none';
                        }}
                      />
                      <div className="absolute inset-0 bg-black/20 flex items-center justify-center">
                        <Video className="h-8 w-8 text-white" />
                      </div>
                      <div className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-all duration-300 flex items-center justify-center">
                        <div className="opacity-0 group-hover:opacity-100 transition-opacity text-white font-semibold">
                          View
                        </div>
                      </div>
                      {item.storagePath && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            requestDelete(item);
                          }}
                          className="absolute top-2 right-2 bg-black/60 text-white rounded-full p-2 opacity-0 group-hover:opacity-100 group-hover:bg-red-600 transition-all"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </motion.div>
                  ))}
                </motion.div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Preview Modal */}
      {/* Media Preview Overlay */}
      {previewOpen && previewItem && (
        <div
          className="fixed inset-0 z-[100] bg-black/95 flex items-center justify-center p-4 backdrop-blur-sm"
          onClick={closePreview}
        >
          <button
            className="absolute top-4 right-4 text-white/70 hover:text-white transition-colors"
            onClick={closePreview}
          >
            <X className="h-8 w-8" />
          </button>

          <button
            className="absolute left-4 top-1/2 -translate-y-1/2 text-white/70 hover:text-white p-2 rounded-full hover:bg-white/10 transition-all"
            onClick={(e) => { e.stopPropagation(); goPrev(); }}
          >
            <ChevronLeft className="h-8 w-8" />
          </button>

          <button
            className="absolute right-4 top-1/2 -translate-y-1/2 text-white/70 hover:text-white p-2 rounded-full hover:bg-white/10 transition-all"
            onClick={(e) => { e.stopPropagation(); goNext(); }}
          >
            <ChevronRight className="h-8 w-8" />
          </button>

          <div className="relative max-w-5xl w-full max-h-[85vh] flex flex-col items-center" onClick={e => e.stopPropagation()}>
            {previewItem.type === 'video' ? (
              <video src={previewItem.url} controls autoPlay className="max-w-full max-h-[80vh] rounded-lg shadow-2xl" />
            ) : (
              <img src={previewItem.url} alt={previewItem.name} className="max-w-full max-h-[80vh] object-contain rounded-lg shadow-2xl" />
            )}
            <div className="mt-4 text-white/80 text-sm font-medium">
              {previewIndex + 1} / {allMedia.length}
            </div>
          </div>
        </div>
      )}

      {/* Confirm Delete */}
      <Dialog open={confirmingDelete} onOpenChange={(open) => !open && cancelDelete()}>
        <DialogContent className="max-w-md p-6 bg-white rounded-2xl shadow-xl">
          <div className="space-y-3 text-left">
            <h3 className="text-lg font-semibold text-app-gray-900">Delete asset?</h3>
            <p className="text-sm text-app-gray-700">
              Are you sure you want to delete this asset? This will permanently remove it from all books and asset references and delete it from storage.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={cancelDelete} disabled={deletingMedia}>Cancel</Button>
              <Button variant="destructive" onClick={handleDelete} disabled={deletingMedia}>
                {deletingMedia ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Deleting...
                  </>
                ) : (
                  'Delete'
                )}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Confirm Album Delete */}
      <Dialog open={confirmingAlbumDelete} onOpenChange={(open) => !open && cancelAlbumDelete()}>
        <DialogContent className="max-w-md p-6 bg-white rounded-2xl shadow-xl">
          <div className="space-y-3 text-left">
            <h3 className="text-lg font-semibold text-app-gray-900">Delete assets?</h3>
            <p className="text-sm text-app-gray-700">
              Are you sure you want to delete these assets? This will remove all media from this group, delete files from storage, and remove references from books.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={cancelAlbumDelete} disabled={deletingAlbum}>Cancel</Button>
              <Button variant="destructive" onClick={handleDeleteAlbum} disabled={deletingAlbum}>
                {deletingAlbum ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Deleting...
                  </>
                ) : (
                  'Delete'
                )}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
      {/* Edit Album Modal */}
      <Dialog open={editModalOpen} onOpenChange={setEditModalOpen}>
        <DialogContent className="max-w-md p-6 bg-white rounded-2xl shadow-xl">
          <DialogHeader>
            <DialogTitle>Edit Assets</DialogTitle>
            <DialogDescription>Update asset details and cover image.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleUpdateAlbum} className="space-y-4 mt-4">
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

            <div className="space-y-2">
              <Label>Cover Image</Label>
              <div
                className="asset-cover-dropzone relative w-40 aspect-[3/4] mx-auto rounded-lg overflow-hidden border-2 border-dashed border-app-gray-300 bg-gray-100 hover:border-app-iris cursor-pointer transition-colors flex items-center justify-center group"
                onClick={() => coverInputRef.current?.click()}
              >
                {coverPreview ? (
                  <>
                    <img src={coverPreview} alt="Cover preview" className="w-full h-full object-cover" />
                    <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                      <span className="text-white font-medium text-sm">Change Cover</span>
                    </div>
                  </>
                ) : (
                  <div className="asset-cover-dropzone-copy text-center text-app-gray-600">
                    <ImageIcon className="h-8 w-8 mx-auto mb-2 opacity-50" />
                    <span className="text-sm">Click to upload cover</span>
                  </div>
                )}
                <input
                  ref={coverInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleCoverSelect}
                />
              </div>
              {coverPreview && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-red-500 hover:text-red-600 hover:bg-red-50 h-auto p-0 text-xs"
                  onClick={(e) => {
                    e.stopPropagation();
                    setCoverPreview(null);
                    setEditingCover(null);
                    if (coverInputRef.current) coverInputRef.current.value = '';
                  }}
                >
                  Remove cover
                </Button>
              )}
            </div>

            <DialogFooter className="pt-4">
              <Button type="button" variant="outline" onClick={() => setEditModalOpen(false)}>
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
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default AlbumDetail;
