import { useState } from 'react';
import { doc, updateDoc } from 'firebase/firestore';
import { useToast } from '@/components/ui/use-toast';
import { firestore } from '@/lib/firebase';

export const useChapterTitleEditing = ({ bookId, chapters, setChapters, canEdit, readOnlyRoute }) => {
  const [editingChapterId, setEditingChapterId] = useState(null);
  const [editingChapterTitle, setEditingChapterTitle] = useState('');
  const [saveConfirmOpen, setSaveConfirmOpen] = useState(false);
  const [pendingChapterEdit, setPendingChapterEdit] = useState(null);
  const { toast } = useToast();

  const handleStartEditChapter = (chapter) => {
    if (!canEdit || readOnlyRoute) {
      toast({
        title: 'Permission Denied',
        description: 'You do not have permission to edit chapters in read mode.',
        variant: 'destructive',
      });
      return;
    }

    if (editingChapterId && editingChapterId !== chapter.id) {
      // There's an unsaved edit in another chapter
      setPendingChapterEdit({ chapterId: chapter.id, originalTitle: chapter.title });
      setSaveConfirmOpen(true);
      return;
    }
    setEditingChapterId(chapter.id);
    setEditingChapterTitle(chapter.title);
  };

  const handleSaveChapterTitle = async (chapterId) => {
    if (readOnlyRoute) {
      toast({
        title: 'Permission Denied',
        description: 'Chapter titles can only be changed in edit mode.',
        variant: 'destructive'
      });
      return;
    }

    const trimmedTitle = editingChapterTitle.trim();
    if (!trimmedTitle) {
      toast({
        title: 'Error',
        description: 'Chapter title cannot be empty.',
        variant: 'destructive'
      });
      return;
    }

    if (trimmedTitle === chapters.find(c => c.id === chapterId)?.title) {
      // No changes, just exit edit mode
      setEditingChapterId(null);
      setEditingChapterTitle('');
      return;
    }

    try {
      const chapterRef = doc(firestore, 'books', bookId, 'chapters', chapterId);
      await updateDoc(chapterRef, { title: trimmedTitle });

      setChapters(chapters.map(c =>
        c.id === chapterId ? { ...c, title: trimmedTitle } : c
      ));

      setEditingChapterId(null);
      setEditingChapterTitle('');
      toast({ title: 'Chapter updated', description: 'Chapter title has been saved.' });
    } catch (error) {
      console.error('Failed to update chapter title:', error);
      toast({
        title: 'Update Error',
        description: 'Failed to update chapter title. Please try again.',
        variant: 'destructive'
      });
    }
  };

  const handleCancelChapterEdit = () => {
    setEditingChapterId(null);
    setEditingChapterTitle('');
    setPendingChapterEdit(null);
  };

  const askBeforeEditingChapter = (chapterId) => {
    const originalTitle = chapters.find((chapter) => chapter.id === chapterId)?.title || '';
    setPendingChapterEdit({ chapterId, originalTitle });
    setSaveConfirmOpen(true);
  };

  const handleChapterTitleBlur = () => {
    if (editingChapterId) {
      const chapter = chapters.find(c => c.id === editingChapterId);
      const hasChanges = editingChapterTitle.trim() !== chapter?.title;

      if (hasChanges) {
        setSaveConfirmOpen(true);
      } else {
        handleCancelChapterEdit();
      }
    }
  };

  const handleSaveConfirm = async () => {
    if (pendingChapterEdit) {
      // User wants to edit another chapter, save current first
      await handleSaveChapterTitle(editingChapterId);
      setEditingChapterId(pendingChapterEdit.chapterId);
      setEditingChapterTitle(pendingChapterEdit.originalTitle);
      setPendingChapterEdit(null);
      setSaveConfirmOpen(false);
    } else {
      // User wants to save current edit
      await handleSaveChapterTitle(editingChapterId);
      setSaveConfirmOpen(false);
    }
  };

  const handleDiscardChanges = () => {
    if (pendingChapterEdit) {
      // Switch to the new chapter without saving
      handleCancelChapterEdit();
      setEditingChapterId(pendingChapterEdit.chapterId);
      setEditingChapterTitle(pendingChapterEdit.originalTitle);
      setPendingChapterEdit(null);
    } else {
      // Just discard current edit
      handleCancelChapterEdit();
    }
    setSaveConfirmOpen(false);
  };

  return {
    editingId: editingChapterId,
    value: editingChapterTitle,
    setValue: setEditingChapterTitle,
    start: handleStartEditChapter,
    save: handleSaveChapterTitle,
    cancel: handleCancelChapterEdit,
    blur: handleChapterTitleBlur,
    askBeforeEditing: askBeforeEditingChapter,
    saveConfirmOpen,
    setSaveConfirmOpen,
    saveConfirmed: handleSaveConfirm,
    discardChanges: handleDiscardChanges,
  };
};
