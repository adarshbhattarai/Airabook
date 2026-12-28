import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Image as ImageIcon, Plus } from 'lucide-react';
import { Helmet } from 'react-helmet';
import { httpsCallable } from 'firebase/functions';
import { EmptyState, LoadingState } from '@/components/app/PageStates';
import PageTitle, { PageContent } from '@/components/app/PageTitle';
import AlbumCard from '@/components/assets/AlbumCard';
import CreateAlbumDialog from '@/components/assets/CreateAlbumDialog';
import DeleteAssetsDialog from '@/components/assets/DeleteAssetsDialog';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/use-toast';
import { useAuth } from '@/context/AuthContext';
import { functions } from '@/lib/firebase';

const FREE_TIER_CUSTOM_ALBUM_LIMIT = 10;

const AssetRegistry = () => {
  const [albums, setAlbums] = useState([]);
  const [loading, setLoading] = useState(true);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [targetAlbum, setTargetAlbum] = useState(null);
  const [deletingAlbum, setDeletingAlbum] = useState(false);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const { user, appUser } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const planTier = appUser?.billing?.planTier || 'free';
  const isFreeTier = planTier === 'free';
  const customAlbumCount = albums.filter((album) => album?.type === 'custom').length;
  const freeTierAlbumLimitReached = isFreeTier && customAlbumCount >= FREE_TIER_CUSTOM_ALBUM_LIMIT;

  const showFreeTierAlbumLimitToast = () => {
    toast({
      title: 'Asset limit reached',
      description: `Free tier allows up to ${FREE_TIER_CUSTOM_ALBUM_LIMIT} custom asset albums. Delete one or upgrade your plan.`,
      variant: 'destructive',
    });
  };

  useEffect(() => {
    const fetchAlbums = async () => {
      if (!user || !appUser) {
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        // Get albums from user's accessibleAlbums array
        const albumsList = appUser.accessibleAlbums || [];
        setAlbums(albumsList);
      } catch (error) {
        console.error('Error fetching albums:', error);
        toast({
          title: 'Error',
          description: 'Failed to load albums. Please try again.',
          variant: 'destructive',
        });
      } finally {
        setLoading(false);
      }
    };

    fetchAlbums();
  }, [user, appUser, toast]);

  const requestDelete = (album) => {
    setTargetAlbum(album);
    setConfirmingDelete(true);
  };

  const cancelDelete = () => {
    setConfirmingDelete(false);
    setTargetAlbum(null);
  };

  const handleDeleteAlbum = async () => {
    if (!targetAlbum) return;
    try {
      setDeletingAlbum(true);
      const call = httpsCallable(functions, 'deleteAlbumAssets');
      await call({ bookId: targetAlbum.id });
      toast({ title: 'Assets deleted' });
      setAlbums((prev) => prev.filter((a) => a.id !== targetAlbum.id));
    } catch (err) {
      console.error('Assets delete failed:', err);
      toast({ title: 'Delete failed', description: err?.message || 'Could not delete assets.', variant: 'destructive' });
    } finally {
      setDeletingAlbum(false);
      cancelDelete();
    }
  };

  if (loading || !appUser) {
    return <PageContent><LoadingState label="Loading your assets..." /></PageContent>;
  }

  return (
    <PageContent>
      <Helmet>
        <title>Asset Registry - Baby Aira</title>
        <meta name="description" content="Browse and manage your photo and video assets attached to your books." />
      </Helmet>

      <PageTitle
        title="Asset registry"
        description="Browse and manage photo and video assets attached to your books."
        actions={(
          <Button variant="appPrimary" className="gap-1.5" onClick={freeTierAlbumLimitReached ? showFreeTierAlbumLimitToast : () => setCreateModalOpen(true)}>
            <Plus aria-hidden="true" className="h-4 w-4" />
            Create new asset
          </Button>
        )}
      />
      {isFreeTier && (
        <p className="-mt-3 mb-5 text-small text-muted-foreground">
          Free tier custom asset albums: {customAlbumCount}/{FREE_TIER_CUSTOM_ALBUM_LIMIT}
        </p>
      )}

      {albums.length === 0 ? (
        <EmptyState icon={ImageIcon} title="No assets yet" description="Start creating books and adding media to see them here.">
          <Button variant="outline" onClick={() => navigate('/dashboard')}>Go to Dashboard</Button>
        </EmptyState>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {albums.map((album) => <AlbumCard key={album.id} album={album} onDelete={() => requestDelete(album)} />)}
        </div>
      )}

      <DeleteAssetsDialog
        open={confirmingDelete}
        title="Delete assets?"
        description="Are you sure you want to delete this asset group? This will remove all media, delete files from storage, and remove references from books."
        deleting={deletingAlbum}
        onCancel={cancelDelete}
        onConfirm={handleDeleteAlbum}
      />
      <CreateAlbumDialog
        open={createModalOpen}
        onOpenChange={setCreateModalOpen}
        isFreeTier={isFreeTier}
        customAlbumCount={customAlbumCount}
        albumLimit={FREE_TIER_CUSTOM_ALBUM_LIMIT}
        onLimitReached={freeTierAlbumLimitReached ? showFreeTierAlbumLimitToast : null}
        onCreated={(created) => setAlbums((prev) => (prev.some((a) => a.id === created.id) ? prev : [created, ...prev]))}
      />
    </PageContent>
  );
};

export default AssetRegistry;
