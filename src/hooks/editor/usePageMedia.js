import { useCallback, useEffect, useRef, useState } from 'react';
import { arrayRemove, arrayUnion, doc, getDoc, updateDoc } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { getDownloadURL, ref as firebaseRef, uploadBytesResumable } from 'firebase/storage';
import { useToast } from '@/components/ui/use-toast';
import { useAuth } from '@/context/AuthContext';
import { firestore, functions, storage } from '@/lib/firebase';
import { convertToEmulatorURL } from '@/lib/pageUtils';
import {
  ensureStorageUploadAuth,
  getStorageUploadDebugContext,
  logStorageUploadFailure,
  resolveStorageUploadAuthorization,
} from '@/lib/storageUpload';

export const MEDIA_PICKER_CONTEXT_EDITOR = 'editor';
export const MEDIA_PICKER_CONTEXT_TEMPLATE = 'template';
export const MEDIA_PICKER_CONTEXT_INLINE = 'inline';

export const usePageMedia = ({
  bookId,
  chapterId,
  page,
  onPageUpdate,
  onUserInput,
  quillRef,
  readOnly,
  canUploadMedia,
  templateMedia,
  persistTemplateDraft,
}) => {
  const { user, appUser } = useAuth();
  const { toast } = useToast();
  const [uploadProgress, setUploadProgress] = useState({});
  const [mediaToDelete, setMediaToDelete] = useState(null);
  const fileInputRef = useRef(null);
  const mediaPickerCloseReasonRef = useRef('idle');
  const [mediaPickerOpen, setMediaPickerOpen] = useState(false);
  const [mediaPickerTab, setMediaPickerTab] = useState('upload');
  const [albums, setAlbums] = useState([]);
  const [selectedAlbumId, setSelectedAlbumId] = useState(null);
  const [albumMedia, setAlbumMedia] = useState([]);
  const [loadingAlbums, setLoadingAlbums] = useState(false);
  const [selectedAssets, setSelectedAssets] = useState([]);
  const [mediaPickerContext, setMediaPickerContext] = useState(MEDIA_PICKER_CONTEXT_EDITOR);

  const ensureMediaUploadAllowed = useCallback(() => {
    if (canUploadMedia) return true;
    toast({
      title: 'Media permission required',
      description: 'You can edit this page, but only the owner or a co-author with Manage media can upload new files. You can still choose existing assets from the asset registry.',
      variant: 'destructive',
    });
    return false;
  }, [canUploadMedia, toast]);

  const ensurePersistedPageForMedia = useCallback(() => {
    if (!page?.id?.startsWith('temp_')) return true;
    toast({
      title: 'Save page first',
      description: 'Save this new page once before uploading or generating media so the asset uses its permanent page ID.',
      variant: 'warning',
    });
    return false;
  }, [page?.id, toast]);

  const uploadTemplateMediaItem = async (file) => {
    if (!file || !user) return null;
    if (!ensureMediaUploadAllowed()) return null;
    if (!ensurePersistedPageForMedia()) return null;
    const isVideo = file.type.startsWith('video');
    const isImage = file.type.startsWith('image');
    if (!isVideo && !isImage) {
      toast({
        title: 'Unsupported file type',
        description: 'Only images and videos are supported.',
        variant: 'destructive',
      });
      return null;
    }
    const mediaType = isVideo ? 'video' : 'image';
    const uniqueFileName = `${Date.now()}_${file.name}`;
    const authTrace = await resolveStorageUploadAuthorization({
      targetId: bookId,
      actorUid: user?.uid || '',
    });
    const storageOwnerUid = authTrace.storageOwnerUid || user.uid;
    const storagePath = `${storageOwnerUid}/${bookId}/${chapterId}/${page.id}/media/${mediaType}/${uniqueFileName}`;
    const storageRef = firebaseRef(storage, storagePath);

    const metadata = {
      customMetadata: {
        originalName: file.name,
        bookId: bookId,
        mediaType: mediaType,
      },
    };

    await ensureStorageUploadAuth({
      storagePath,
      uploadSource: 'page_editor_template_media',
    });

    const uploadTask = uploadBytesResumable(storageRef, file, metadata);

    return await new Promise((resolve, reject) => {
      uploadTask.on(
        'state_changed',
        (snapshot) => {
          const progress = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
          setUploadProgress((prev) => ({ ...prev, [file.name]: progress }));
        },
        async (error) => {
          logStorageUploadFailure({
            error,
            storagePath,
            file,
            uploadSource: 'page_editor_template_media',
            userUid: user?.uid || '',
            extra: {
              bookId,
              chapterId,
              pageId: page?.id || '',
              authTrace,
              ...(await getStorageUploadDebugContext()),
            },
          });
          setUploadProgress((prev) => {
            const next = { ...prev };
            delete next[file.name];
            return next;
          });
          reject(error);
        },
        async () => {
          const downloadURL = await getDownloadURL(uploadTask.snapshot.ref);
          setUploadProgress((prev) => {
            const next = { ...prev };
            delete next[file.name];
            return next;
          });
          resolve({
            url: convertToEmulatorURL(downloadURL),
            storagePath,
            name: file.name,
            type: mediaType,
            mimeType: file.type || undefined,
            albumId: bookId,
            source: 'upload',
          });
        }
      );
    });
  };

  const handleTemplateImageUpload = async (file) => {
    const mediaItem = await uploadTemplateMediaItem(file);
    return mediaItem?.url || null;
  };

  const handleTemplateAddImages = async (files = []) => {
    if (readOnly) return;
    if (!Array.isArray(files) || files.length === 0) return;
    const editableExisting = templateMedia.filter((item) => !item.isLegacyFallback);
    const remainingSlots = Math.max(0, 5 - editableExisting.length);
    const nextFiles = files.slice(0, remainingSlots);
    if (nextFiles.length === 0) {
      toast({
        title: 'Media limit reached',
        description: 'You can add up to 5 photos or videos per baby journal page.',
        variant: 'destructive',
      });
      return;
    }

    const uploadedItems = [];
    for (const file of nextFiles) {
      const uploaded = await uploadTemplateMediaItem(file);
      if (uploaded) {
        uploadedItems.push(uploaded);
      }
    }
    if (uploadedItems.length === 0) return;

    persistTemplateDraft({ templateMedia: [...editableExisting, ...uploadedItems].slice(0, 5) });
    onUserInput?.(page.id);
  };

  const handleTemplateRemoveImage = (mediaItemToRemove) => {
    if (readOnly) return;
    const editableExisting = templateMedia.filter((item) => !item.isLegacyFallback);
    const removeKey = mediaItemToRemove?.storagePath || mediaItemToRemove?.url;
    const nextMedia = editableExisting.filter((item) => {
      const itemKey = item?.storagePath || item?.url;
      return itemKey !== removeKey;
    });
    persistTemplateDraft({ templateMedia: nextMedia });
    onUserInput?.(page.id);
  };

  useEffect(() => {
    const availableAlbums = appUser?.accessibleAlbums || [];
    setAlbums(availableAlbums);
    if (!selectedAlbumId && availableAlbums.length > 0) {
      setSelectedAlbumId(availableAlbums[0].id);
    } else if (availableAlbums.length === 0) {
      setSelectedAlbumId(null);
    }
  }, [appUser, selectedAlbumId]);

  useEffect(() => {
    if (!mediaPickerOpen || mediaPickerTab !== 'library' || !selectedAlbumId) {
      return;
    }

    let isMounted = true;
    const fetchAlbumMedia = async () => {
      try {
        setLoadingAlbums(true);
        setAlbumMedia([]);
        const albumRef = doc(firestore, 'albums', selectedAlbumId);
        const albumSnap = await getDoc(albumRef);
        if (!albumSnap.exists()) {
          toast({ title: 'Album not found', description: 'Please pick another album.', variant: 'destructive' });
          return;
        }

        const data = albumSnap.data();
        const images = (data.images || []).map((item) => {
          const url = typeof item === 'string' ? item : item.url;
          const storagePath = typeof item === 'string' ? null : item.storagePath;
          return {
            url: convertToEmulatorURL(url),
            storagePath,
            type: 'image',
            name: typeof item === 'string' ? (url?.split('/')?.pop() || 'Image') : (item.name || item.fileName || 'Image'),
          };
        });
        const videos = (data.videos || []).map((item) => {
          const url = typeof item === 'string' ? item : item.url;
          const storagePath = typeof item === 'string' ? null : item.storagePath;
          return {
            url: convertToEmulatorURL(url),
            storagePath,
            type: 'video',
            name: typeof item === 'string' ? (url?.split('/')?.pop() || 'Video') : (item.name || item.fileName || 'Video'),
          };
        });

        if (isMounted) {
          setAlbumMedia([...images, ...videos]);
        }
      } catch (error) {
        console.error('Failed to load album assets', error);
        toast({ title: 'Unable to load assets', description: error.message || 'Try again later.', variant: 'destructive' });
      } finally {
        if (isMounted) setLoadingAlbums(false);
      }
    };

    fetchAlbumMedia();

    return () => { isMounted = false; };
  }, [mediaPickerOpen, mediaPickerTab, selectedAlbumId, toast]);

  const handleFileSelect = async (event) => {
    if (readOnly) return;
    if (!ensureMediaUploadAllowed()) {
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      return;
    }
    const files = Array.from(event.target.files || []);
    if (files.length === 0) return;

    if (mediaPickerContext === MEDIA_PICKER_CONTEXT_INLINE && files.length > 1) {
      toast({
        title: 'Select one image',
        description: 'Inline image mode supports one image at a time.',
        variant: 'warning',
      });
      return;
    }

    // Limit to 5 media items per /media insertion (Option C)
    if (files.length > 5) {
      toast({
        title: 'Too many files',
        description: 'You can select up to 5 media items at a time. Please select fewer files.',
        variant: 'destructive',
      });
      return;
    }

    mediaPickerCloseReasonRef.current = 'insert';
    setMediaPickerOpen(false);

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }

    if (mediaPickerContext === MEDIA_PICKER_CONTEXT_TEMPLATE) {
      await handleTemplateAddImages(files);
      return;
    }

    // Upload each file, collect results, then insert as blocks
    files.forEach(file => handleUpload(file));
  };

  const openFileDialog = () => {
    if (readOnly) return;
    if (!ensureMediaUploadAllowed()) return;
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    }
  };

  // `/media` indexes media on the page without creating a BlockNote block. Only
  // `/image` places an image in the note HTML.
  const persistEmbeddedMedia = async (mediaItems = []) => {
    const validItems = mediaItems.filter((item) => item?.url);
    if (validItems.length === 0) return;

    const pageRef = doc(firestore, 'books', bookId, 'chapters', chapterId, 'pages', page.id);
    const embeddedItems = validItems.map((item) => ({ ...item, source: 'pageMedia' }));
    await updateDoc(pageRef, { embeddedMedia: arrayUnion(...embeddedItems) });

    const existingEmbeddedMedia = Array.isArray(page.embeddedMedia) ? page.embeddedMedia : [];
    const knownKeys = new Set(existingEmbeddedMedia.map((item) => item?.storagePath || item?.url));
    const additions = embeddedItems.filter((item) => {
      const key = item.storagePath || item.url;
      if (knownKeys.has(key)) return false;
      knownKeys.add(key);
      return true;
    });
    onPageUpdate({ ...page, embeddedMedia: [...existingEmbeddedMedia, ...additions] });
  };

  const handleUpload = async (file) => {
    if (readOnly) return;
    if (!file || !user) return;
    if (!ensureMediaUploadAllowed()) return;
    if (!ensurePersistedPageForMedia()) return;

    // Determine media type from file
    const isVideo = file.type.startsWith('video');
    const isImage = file.type.startsWith('image');

    if (!isVideo && !isImage) {
      toast({
        title: 'Unsupported file type',
        description: 'Only images and videos are supported.',
        variant: 'destructive'
      });
      return;
    }

    const mediaType = isVideo ? 'video' : 'image';
    const uniqueFileName = `${Date.now()}_${file.name}`;
    const authTrace = await resolveStorageUploadAuthorization({
      targetId: bookId,
      actorUid: user?.uid || '',
    });
    const storageOwnerUid = authTrace.storageOwnerUid || user.uid;
    const storagePath = `${storageOwnerUid}/${bookId}/${chapterId}/${page.id}/media/${mediaType}/${uniqueFileName}`;
    const storageRef = firebaseRef(storage, storagePath);

    const metadata = {
      customMetadata: {
        originalName: file.name,
        bookId: bookId,
        mediaType: mediaType
      }
    };

    try {
      await ensureStorageUploadAuth({
        storagePath,
        uploadSource: 'page_editor_media',
      });
    } catch (error) {
      logStorageUploadFailure({
        error,
        storagePath,
        file,
        uploadSource: 'page_editor_media',
        userUid: user?.uid || '',
        extra: {
          bookId,
          chapterId,
          pageId: page?.id || '',
          authTrace,
          ...(await getStorageUploadDebugContext()),
        },
      });
      toast({ title: 'Upload Error', description: error.message, variant: 'destructive' });
      return;
    }

    const uploadTask = uploadBytesResumable(storageRef, file, metadata);

    uploadTask.on('state_changed',
      (snapshot) => {
        const progress = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
        setUploadProgress(prev => ({ ...prev, [file.name]: progress }));
      },
      async (error) => {
        logStorageUploadFailure({
          error,
          storagePath,
          file,
          uploadSource: 'page_editor_media',
          userUid: user?.uid || '',
          extra: {
            bookId,
            chapterId,
            pageId: page?.id || '',
            authTrace,
            ...(await getStorageUploadDebugContext()),
          },
        });
        toast({ title: 'Upload Error', description: error.message, variant: 'destructive' });
        setUploadProgress(prev => {
          const next = { ...prev };
          delete next[file.name];
          return next;
        });
      },
      () => {
        getDownloadURL(uploadTask.snapshot.ref).then(async (downloadURL) => {
          const mediaData = {
            url: downloadURL,
            storagePath,
            name: file.name,
            type: mediaType,
            mimeType: file.type || undefined,
            albumId: bookId,
            source: 'upload',
          };

          const isInlineContext = mediaPickerContext === MEDIA_PICKER_CONTEXT_INLINE;
          if (isInlineContext) {
            const mediaToInsert = [{ ...mediaData, previewWidth: 154 }];
            if (quillRef.current?.hasPendingDropzone?.() && quillRef.current?.replaceDropzoneWithMedia) {
              quillRef.current.replaceDropzoneWithMedia(mediaToInsert);
            } else if (quillRef.current?.insertMediaBlocks) {
              quillRef.current.insertMediaBlocks(mediaToInsert);
            }
          } else {
            await persistEmbeddedMedia([mediaData]);
          }

          setUploadProgress(prev => {
            const next = { ...prev };
            delete next[file.name];
            return next;
          });
          toast({
            title: 'Upload Success',
            description: isInlineContext ? `"${file.name}" has been inserted.` : `"${file.name}" has been added to page media.`,
          });
        }).catch((error) => {
          console.error('Failed to add uploaded media to the page:', error);
          toast({ title: 'Upload Error', description: error.message || 'Could not add media to the page.', variant: 'destructive' });
          setUploadProgress((prev) => {
            const next = { ...prev };
            delete next[file.name];
            return next;
          });
        });
      }
    );
  };

  const toggleAssetSelection = (asset) => {
    if (readOnly) return;
    setSelectedAssets(prev => {
      const isSelected = prev.some(a => (a.storagePath || a.url) === (asset.storagePath || asset.url));
      if (isSelected) {
        return prev.filter(a => (a.storagePath || a.url) !== (asset.storagePath || asset.url));
      } else {
        return [...prev, asset];
      }
    });
  };

  const handleSaveSelectedAssets = async () => {
    if (readOnly) return;
    if (selectedAssets.length === 0) return;

    if (mediaPickerContext === MEDIA_PICKER_CONTEXT_INLINE && selectedAssets.length > 1) {
      toast({
        title: 'Select one image',
        description: 'Inline image mode supports one image at a time.',
        variant: 'warning',
      });
      return;
    }

    // Option C: Limit to 5 media items per /media insertion
    if (selectedAssets.length > 5) {
      toast({
        title: 'Too many items selected',
        description: 'You can select up to 5 media items at a time. Please select fewer items.',
        variant: 'destructive',
      });
      return;
    }

    if (mediaPickerContext === MEDIA_PICKER_CONTEXT_TEMPLATE) {
      const editableExisting = templateMedia.filter((item) => !item.isLegacyFallback);
      const remainingSlots = Math.max(0, 5 - editableExisting.length);
      if (remainingSlots === 0) {
        toast({
          title: 'Media limit reached',
          description: 'You can add up to 5 photos or videos per baby journal page.',
          variant: 'destructive',
        });
        return;
      }

      const mediaToInsert = selectedAssets
        .slice(0, remainingSlots)
        .map((asset) => ({
          url: asset.url,
          storagePath: asset.storagePath || asset.url,
          name: asset.name || 'Asset',
          type: asset.type === 'video' ? 'video' : 'image',
          ...(selectedAlbumId || asset.albumId ? { albumId: selectedAlbumId || asset.albumId } : {}),
        }));

      persistTemplateDraft({ templateMedia: [...editableExisting, ...mediaToInsert].slice(0, 5) });
      onUserInput?.(page.id);
      toast({
        title: 'Media added',
        description: `${mediaToInsert.length} media item(s) added from asset registry.`,
      });

      setSelectedAssets([]);
      mediaPickerCloseReasonRef.current = 'insert';
      setMediaPickerOpen(false);
      return;
    }

    // `/media` indexes page media; `/image` is the only inline block flow.
    const mediaToInsert = selectedAssets.map(asset => ({
      url: asset.url,
      storagePath: asset.storagePath || asset.url,
      name: asset.name || 'Asset',
      albumId: selectedAlbumId,
      type: asset.type === 'video' ? 'video' : 'image',
      ...(asset.mimeType ? { mimeType: asset.mimeType } : {}),
      source: 'assetRegistry',
    }));

    const isInlineContext = mediaPickerContext === MEDIA_PICKER_CONTEXT_INLINE;
    if (isInlineContext) {
      const mediaToInsertWithLayout = mediaToInsert.map((item) => ({ ...item, previewWidth: 154 }));
      if (quillRef.current?.hasPendingDropzone?.() && quillRef.current?.replaceDropzoneWithMedia) {
        quillRef.current.replaceDropzoneWithMedia(mediaToInsertWithLayout);
      } else if (quillRef.current?.insertMediaBlocks) {
        quillRef.current.insertMediaBlocks(mediaToInsertWithLayout);
      }
    } else {
      try {
        await persistEmbeddedMedia(mediaToInsert);
      } catch (error) {
        console.error('Failed to attach media to page:', error);
        toast({ title: 'Attach failed', description: error.message || 'Could not add media to the page.', variant: 'destructive' });
        return;
      }
    }

    // Track usage for all album assets
    for (const asset of selectedAssets) {
      try {
        const trackUsage = httpsCallable(functions, 'trackMediaUsage');
        await trackUsage({
          albumId: selectedAlbumId,
          storagePath: asset.storagePath,
          bookId,
          chapterId,
          pageId: page.id
        });
      } catch (trackError) {
        console.error('Failed to track usage:', trackError);
      }
    }

    toast({
      title: 'Assets added',
      description: isInlineContext
        ? `${mediaToInsert.length} media item(s) inserted from library.`
        : `${mediaToInsert.length} media item(s) added to page media.`,
    });

    setSelectedAssets([]);
    mediaPickerCloseReasonRef.current = 'insert';
    setMediaPickerOpen(false);
  };

  const handleMediaDelete = (mediaItemToDelete) => {
    if (readOnly) return;
    setMediaToDelete(mediaItemToDelete);
  };

  const confirmMediaDelete = async () => {
    if (readOnly) return;
    if (!mediaToDelete) return;

    const pageRef = doc(firestore, 'books', bookId, 'chapters', chapterId, 'pages', page.id);
    try {
      await updateDoc(pageRef, { media: arrayRemove(mediaToDelete) });

      if (mediaToDelete.albumId && mediaToDelete.storagePath) {
        try {
          const untrackUsage = httpsCallable(functions, 'untrackMediaUsage');
          await untrackUsage({
            albumId: mediaToDelete.albumId,
            storagePath: mediaToDelete.storagePath,
            bookId,
            chapterId,
            pageId: page.id
          });
        } catch (untrackError) {
          console.error('Failed to untrack usage:', untrackError);
        }
      }

      onPageUpdate({
        ...page,
        media: (page.media || []).filter(m => m.storagePath !== mediaToDelete.storagePath),
      });
      toast({ title: 'Success', description: 'Media deleted.' });
    } catch {
      toast({ title: 'Deletion Error', description: 'Could not update page details.', variant: 'destructive' });
    } finally {
      setMediaToDelete(null);
    }
  };

  const openMediaPicker = (context = MEDIA_PICKER_CONTEXT_EDITOR, tab = 'upload') => {
    if (readOnly) return;
    setMediaPickerContext(context);
    setMediaPickerTab(!canUploadMedia && tab === 'upload' ? 'library' : tab);
    setSelectedAssets([]);
    setMediaPickerOpen(true);
  };

  // NEW: Handle /media command from editor - opens media picker dialog
  const handleMediaRequest = (context = MEDIA_PICKER_CONTEXT_EDITOR) => {
    openMediaPicker(context);
  };

  const handleMediaPickerOpenChange = (open) => {
    setMediaPickerOpen(open);
    if (!open) {
      const shouldClearInlineDropzone =
        mediaPickerCloseReasonRef.current !== 'insert' &&
        mediaPickerContext === MEDIA_PICKER_CONTEXT_INLINE;
      if (shouldClearInlineDropzone && quillRef.current?.hasPendingDropzone?.()) {
        quillRef.current.clearPendingDropzone?.();
      }
      mediaPickerCloseReasonRef.current = 'idle';
      setSelectedAssets([]);
      setMediaPickerContext(MEDIA_PICKER_CONTEXT_EDITOR);
    }
  };

  return {
    uploadProgress,
    fileInputRef,
    ensureMediaUploadAllowed,
    ensurePersistedPageForMedia,
    handleTemplateImageUpload,
    handleTemplateAddImages,
    handleTemplateRemoveImage,
    handleFileSelect,
    openFileDialog,
    mediaPickerOpen,
    mediaPickerContext,
    mediaPickerTab,
    setMediaPickerTab,
    albums,
    selectedAlbumId,
    setSelectedAlbumId,
    albumMedia,
    loadingAlbums,
    selectedAssets,
    setSelectedAssets,
    toggleAssetSelection,
    handleSaveSelectedAssets,
    openMediaPicker,
    handleMediaRequest,
    handleMediaPickerOpenChange,
    mediaToDelete,
    setMediaToDelete,
    handleMediaDelete,
    confirmMediaDelete,
  };
};
