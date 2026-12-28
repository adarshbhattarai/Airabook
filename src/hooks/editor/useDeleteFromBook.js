import { useState } from 'react';
import { deleteDoc, doc, writeBatch } from 'firebase/firestore';
import { useToast } from '@/components/ui/use-toast';
import { firestore } from '@/lib/firebase';

export const useDeleteFromBook = ({
  bookId,
  chapters,
  setChapters,
  pages,
  setPages,
  pageDrafts,
  setPageDrafts,
  selectedPageId,
  setSelectedPageId,
  isOwner,
  readOnlyRoute,
  removeTempPage,
  fetchChapters,
}) => {
  const [modalState, setModalState] = useState({ isOpen: false });
  const { toast } = useToast();

  const openDeleteModal = (type, data) => {
    const displayPageTitle = (data?.pageName || '').trim() || data?.shortNote || 'Untitled Page';
    setModalState({
      isOpen: true,
      type,
      data,
      title: `Delete ${type}?`,
      description: type === 'chapter'
        ? `Are you sure you want to permanently delete "${data.title}" and all its pages? This action cannot be undone.`
        : `Are you sure you want to permanently delete "${displayPageTitle}"? This action cannot be undone.`,
    });
  };
  const closeModal = () => setModalState({ isOpen: false });

  const handleConfirmDelete = async () => {
    const { type, data } = modalState;
    if (type === 'chapter') await handleDeleteChapter(data.id);
    else if (type === 'page') {
      if (data.pageId?.startsWith('temp_')) {
        removeTempPage(data.pageId);
      } else {
        handleDeletePage(data.chapterId, data.pageId, data.pageIndex);
      }
    }
    closeModal();
  };

  const handleDeleteChapter = async (chapterId) => {
    if (!isOwner || readOnlyRoute) {
      toast({
        title: 'Permission Denied',
        description: 'Only the book owner can delete chapters in edit mode.',
        variant: 'destructive',
      });
      return;
    }

    toast({ title: 'Deleting Chapter...', description: 'This may take a moment.' });
    const chapterRef = doc(firestore, 'books', bookId, 'chapters', chapterId);
    await deleteDoc(chapterRef);
    toast({ title: 'Success', description: 'Chapter has been deleted.' });
    fetchChapters();
  };

  const handleDeletePage = (chapterId, pageId, pageIndex) => {
    if (readOnlyRoute) {
      toast({
        title: 'Permission Denied',
        description: 'Pages can only be deleted in edit mode.',
        variant: 'destructive',
      });
      return;
    }

    const previousPages = pages;
    const previousChapters = chapters;
    const previousSelectedPageId = selectedPageId;
    const previousPageDrafts = pageDrafts;

    const newPages = pages.filter((p) => p.id !== pageId);
    const newChapters = chapters.map((c) => (
      c.id === chapterId
        ? { ...c, pagesSummary: (c.pagesSummary || []).filter((p) => p.pageId !== pageId) }
        : c
    ));

    setPages(newPages);
    setChapters(newChapters);
    setPageDrafts((prev) => {
      const next = { ...prev };
      delete next[pageId];
      return next;
    });

    if (selectedPageId === pageId) {
      if (newPages.length > 0) {
        const newIndex = Math.max(0, pageIndex - 1);
        setSelectedPageId(newPages[newIndex]?.id || null);
      } else {
        setSelectedPageId(null);
      }
    }

    const pageRef = doc(firestore, 'books', bookId, 'chapters', chapterId, 'pages', pageId);
    const chapterRef = doc(firestore, 'books', bookId, 'chapters', chapterId);
    const chapter = chapters.find((c) => c.id === chapterId);
    const batch = writeBatch(firestore);
    batch.delete(pageRef);

    if (chapter) {
      const updatedPagesSummary = (chapter.pagesSummary || []).filter((p) => p.pageId !== pageId);
      batch.update(chapterRef, { pagesSummary: updatedPagesSummary });
    }

    batch.commit()
      .then(() => {
        toast({ title: 'Page has been deleted' });
      })
      .catch((error) => {
        console.error('Failed to delete page:', error);
        setPages(previousPages);
        setChapters(previousChapters);
        setSelectedPageId(previousSelectedPageId);
        setPageDrafts(previousPageDrafts);
        toast({
          title: 'Delete failed',
          description: error?.message || 'Could not delete the page. Please try again.',
          variant: 'destructive',
        });
      });
  };

  return {
    modalState,
    openDeleteModal,
    closeModal,
    handleConfirmDelete,
  };
};
