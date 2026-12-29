import { useState } from 'react';
import { doc, updateDoc } from 'firebase/firestore';
import { useToast } from '@/components/ui/use-toast';
import { firestore } from '@/lib/firebase';

export const usePageNameEditing = ({ bookId, chapters, setChapters, setPages, canEdit, readOnlyRoute }) => {
  const [editingPageId, setEditingPageId] = useState(null);
  const [editingPageName, setEditingPageName] = useState('');
  const [isSavingPageName, setIsSavingPageName] = useState(false);
  const { toast } = useToast();

  const handleStartEditPageName = (pageSummary) => {
    if (!canEdit || readOnlyRoute) return;
    setEditingPageId(pageSummary.pageId);
    setEditingPageName(pageSummary.pageName || '');
  };

  const handleCancelEditPageName = () => {
    setEditingPageId(null);
    setEditingPageName('');
    setIsSavingPageName(false);
  };

  const handleSavePageName = async (chapterId, pageSummary) => {
    if (!editingPageId || editingPageId !== pageSummary.pageId || isSavingPageName) return;
    const nextPageName = editingPageName.trim();
    const currentPageName = (pageSummary.pageName || '').trim();

    if (nextPageName === currentPageName) {
      handleCancelEditPageName();
      return;
    }

    setIsSavingPageName(true);
    try {
      const pageRef = doc(firestore, 'books', bookId, 'chapters', chapterId, 'pages', pageSummary.pageId);
      const chapter = chapters.find((c) => c.id === chapterId);
      const updatedPagesSummary = (chapter?.pagesSummary || []).map((ps) => (
        ps.pageId === pageSummary.pageId ? { ...ps, pageName: nextPageName } : ps
      ));
      const chapterRef = doc(firestore, 'books', bookId, 'chapters', chapterId);

      await Promise.all([
        updateDoc(pageRef, {
          pageName: nextPageName,
          updatedAt: new Date(),
        }),
        updateDoc(chapterRef, {
          pagesSummary: updatedPagesSummary,
          updatedAt: new Date(),
        })
      ]);

      setPages((prev) => prev.map((p) => (
        p.id === pageSummary.pageId ? { ...p, pageName: nextPageName } : p
      )));
      setChapters((prev) => prev.map((chapterItem) => {
        if (chapterItem.id !== chapterId) return chapterItem;
        return {
          ...chapterItem,
          pagesSummary: (chapterItem.pagesSummary || []).map((ps) => (
            ps.pageId === pageSummary.pageId ? { ...ps, pageName: nextPageName } : ps
          ))
        };
      }));
      toast({ title: 'Page name updated' });
      handleCancelEditPageName();
    } catch (error) {
      console.error('Failed to update page name:', error);
      toast({
        title: 'Update Error',
        description: 'Failed to update page name. Please try again.',
        variant: 'destructive'
      });
      setIsSavingPageName(false);
    }
  };

  return {
    editingId: editingPageId,
    value: editingPageName,
    setValue: setEditingPageName,
    start: handleStartEditPageName,
    save: handleSavePageName,
    cancel: handleCancelEditPageName,
  };
};
