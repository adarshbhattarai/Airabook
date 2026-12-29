import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { doc, getDoc } from 'firebase/firestore';
import { useToast } from '@/components/ui/use-toast';
import { useAuth } from '@/context/AuthContext';
import { albumMedia } from '@/lib/albumMedia';
import { convertToEmulatorURL } from '@/lib/emulatorUrl';
import { firestore } from '@/lib/firebase';
import { resolveStorageUploadAuthorization } from '@/lib/storageUpload';

/** Loads one album with what the signed-in person may do to it, and keeps the page's copy up to date after changes. */
export default function useAlbum(bookId) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { toast } = useToast();
  const [album, setAlbum] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [canUploadMedia, setCanUploadMedia] = useState(false);
  const [canEditAlbum, setCanEditAlbum] = useState(false);
  const [canDeleteAlbumAssets, setCanDeleteAlbumAssets] = useState(false);
  const [permissionHint, setPermissionHint] = useState('');
  const [hasBook, setHasBook] = useState(false);
  // The grid and the preview share this list, and every action names its item, never its position.
  const allMedia = useMemo(() => albumMedia(album, convertToEmulatorURL), [album]);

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

      try {
        setLoading(true);
        setLoadFailed(false);
        // Query single album document
        const albumRef = doc(firestore, 'albums', bookId);

        const albumSnap = await getDoc(albumRef);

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

  // An album without a book belongs to its owner. Only a book album needs the book's owner looked up.
  const resolveUploadOwner = async () => (hasBook
    ? resolveStorageUploadAuthorization({ targetId: bookId, actorUid: user?.uid || '' })
    : { storageOwnerUid: album.accessPermission?.ownerId, targetKind: 'standalone_album' });

  /**
   * Takes a deleted item off the page. The Storage delete triggers `onMediaDelete`, which updates Firestore a
   * little later, so fetching the album again right away could still show the item.
   */
  const forgetMedia = (item) => {
    setAlbum((prev) => {
      if (!prev) return prev;

      const prevImages = prev.images || [];
      const prevVideos = prev.videos || [];

      const matchesStoragePath = (entry) => {
        if (!entry) return false;
        if (typeof entry === 'string') return false;
        return entry.storagePath === item.storagePath;
      };

      const nextImages = item.type === 'image'
        ? prevImages.filter((e) => !matchesStoragePath(e))
        : prevImages;
      const nextVideos = item.type === 'video'
        ? prevVideos.filter((e) => !matchesStoragePath(e))
        : prevVideos;

      const nextCount = (nextImages?.length || 0) + (nextVideos?.length || 0);

      // If we deleted the cover image, pick the next image (if any)
      let nextCover = prev.coverImage;
      if (item.type === 'image' && prev.coverImage) {
        const prevCoverEmu = convertToEmulatorURL(prev.coverImage);
        if (prevCoverEmu === item.url) {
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
  };

  return {
    album, setAlbum, allMedia, loading, loadFailed, canUploadMedia, canEditAlbum, canDeleteAlbumAssets, permissionHint,
    resolveUploadOwner, forgetMedia,
  };
}
