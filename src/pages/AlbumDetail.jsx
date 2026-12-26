import React, { useState, useRef } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Image as ImageIcon, Loader2, Pencil, Upload } from 'lucide-react';
import { Helmet } from 'react-helmet';
import { httpsCallable } from 'firebase/functions';
import { EmptyState, LoadingState } from '@/components/app/PageStates';
import PageTitle, { PageContent } from '@/components/app/PageTitle';
import DeleteAssetsDialog from '@/components/assets/DeleteAssetsDialog';
import EditAlbumDialog from '@/components/assets/EditAlbumDialog';
import MediaGrid from '@/components/assets/MediaGrid';
import MediaPreview from '@/components/assets/MediaPreview';
import useAlbum from '@/components/assets/useAlbum';
import useAlbumUpload from '@/components/assets/useAlbumUpload';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/use-toast';
import { mediaCountLabel } from '@/lib/albumMedia';
import { functions } from '@/lib/firebase';

const AlbumDetail = () => {
  const { bookId } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const {
    album, setAlbum, allMedia, loading, loadFailed, canUploadMedia, canEditAlbum, canDeleteAlbumAssets, permissionHint,
    resolveUploadOwner, forgetMedia,
  } = useAlbum(bookId);
  const { uploading, handleFileSelect } = useAlbumUpload({ bookId, canUploadMedia, permissionHint, resolveUploadOwner, setAlbum });
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewKey, setPreviewKey] = useState('');
  const [mediaToDelete, setMediaToDelete] = useState(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [confirmingAlbumDelete, setConfirmingAlbumDelete] = useState(false);
  const [deletingMedia, setDeletingMedia] = useState(false);
  const [deletingAlbum, setDeletingAlbum] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const fileInputRef = useRef(null);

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

      forgetMedia(item);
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

  const images = allMedia.filter((item) => item.type === 'image');
  const videos = allMedia.filter((item) => item.type === 'video');
  const hasMedia = images.length > 0 || videos.length > 0;

  const backLink = (
    <Button variant="ghost" size="sm" className="-ml-2.5 mb-3 gap-1.5 text-muted-foreground" onClick={() => navigate('/media')}>
      <ArrowLeft aria-hidden="true" className="h-4 w-4" />Back to assets
    </Button>
  );

  if (loadFailed && !loading) {
    return (
      <PageContent>
        <EmptyState role="alert" icon={AlertCircle} title="This album could not be opened" description="It may have been deleted, or you may not have access to it.">
          <Button variant="outline" onClick={() => navigate('/media')}>Back to assets</Button>
        </EmptyState>
      </PageContent>
    );
  }

  if (loading || !album) {
    return <PageContent>{backLink}<LoadingState label="Loading assets..." /></PageContent>;
  }

  const uploadButton = (
    <Button variant="appPrimary" className="gap-1.5" onClick={() => fileInputRef.current?.click()} disabled={uploading || !canUploadMedia}>
      {uploading ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : <Upload aria-hidden="true" className="h-4 w-4" />}
      {uploading ? 'Uploading...' : 'Upload media'}
    </Button>
  );

  return (
    <PageContent>
      <Helmet>
        <title>{album.name || 'Assets'} - Media Gallery</title>
      </Helmet>
      <input ref={fileInputRef} type="file" accept="image/*,video/*" multiple aria-label="Photos and videos to upload" className="hidden" onChange={handleFileSelect} />

      {backLink}
      <PageTitle
        className={permissionHint ? 'mb-2' : undefined}
        title={album.name || 'Asset'}
        description={mediaCountLabel(album.mediaCount)}
        actions={(
          <>
            <Button variant="ghost" size="icon" className="text-muted-foreground" onClick={() => setEditModalOpen(true)} disabled={!canEditAlbum} title="Edit asset details" aria-label="Edit asset details">
              <Pencil className="h-4 w-4" />
            </Button>
            <Button variant="outline" className="text-destructive hover:text-destructive [.theme-matrix_&]:!text-red-300" onClick={requestAlbumDelete} disabled={deletingAlbum || !canDeleteAlbumAssets}>
              {deletingAlbum ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Deleting...</> : 'Delete assets'}
            </Button>
            {uploadButton}
          </>
        )}
      />
      {permissionHint && <p className="mb-6 text-small text-muted-foreground">{permissionHint}</p>}

      {hasMedia ? (
        <>
          {images.length > 0 && <MediaGrid type="image" items={images} onOpen={openPreview} onDelete={requestDelete} />}
          {videos.length > 0 && <MediaGrid type="video" items={videos} onOpen={openPreview} onDelete={requestDelete} />}
        </>
      ) : (
        <EmptyState icon={ImageIcon} title="No Media Yet" description="Upload media to see it here.">{uploadButton}</EmptyState>
      )}

      {previewOpen && <MediaPreview media={allMedia} openKey={previewKey} onChange={setPreviewKey} onClose={closePreview} />}

      <DeleteAssetsDialog
        open={confirmingDelete}
        title="Delete asset?"
        description="Are you sure you want to delete this asset? This will permanently remove it from all books and asset references and delete it from storage."
        deleting={deletingMedia}
        onCancel={cancelDelete}
        onConfirm={handleDelete}
      />
      <DeleteAssetsDialog
        open={confirmingAlbumDelete}
        title="Delete assets?"
        description="Are you sure you want to delete these assets? This will remove all media from this group, delete files from storage, and remove references from books."
        deleting={deletingAlbum}
        onCancel={cancelAlbumDelete}
        onConfirm={handleDeleteAlbum}
      />
      {editModalOpen && (
        <EditAlbumDialog
          bookId={bookId}
          album={album}
          resolveUploadOwner={resolveUploadOwner}
          onClose={() => setEditModalOpen(false)}
          onSaved={(changes) => setAlbum((prev) => ({ ...prev, ...changes }))}
        />
      )}
    </PageContent>
  );
};

export default AlbumDetail;
