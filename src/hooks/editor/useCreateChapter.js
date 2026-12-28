import { useRef, useState } from 'react';
import { httpsCallable } from 'firebase/functions';
import { useToast } from '@/components/ui/use-toast';
import { useAuth } from '@/context/AuthContext';
import { functions } from '@/lib/firebase';
import { compareOrder } from '@/lib/bookPages';
import { getMidpointString } from '@/lib/pageUtils';

export const useCreateChapter = ({
  bookId,
  chapters,
  setChapters,
  setPages,
  setExpandedChapters,
  setSelectedChapterId,
  navigateToChapter,
  canEdit,
  readOnlyRoute,
}) => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [newChapterTitle, setNewChapterTitle] = useState('');
  const [isCreatingChapter, setIsCreatingChapter] = useState(false);
  const isCreatingChapterRef = useRef(false);

  const handleCreateChapter = async (e) => {
    e.preventDefault();
    if (!canEdit || readOnlyRoute) {
      toast({
        title: 'Permission Denied',
        description: 'You do not have permission to create chapters in read mode.',
        variant: 'destructive',
      });
      return;
    }
    if (!newChapterTitle.trim() || !user) return;
    if (isCreatingChapterRef.current) return;
    const normalizedTitle = newChapterTitle.trim();
    isCreatingChapterRef.current = true;
    setIsCreatingChapter(true);
    try {
      const newOrder = getMidpointString(chapters[chapters.length - 1]?.order);
      const addChapterFn = httpsCallable(functions, 'addChapter');
      const result = await addChapterFn({
        bookId,
        title: normalizedTitle,
        order: newOrder,
      });

      const chapterId = result?.data?.chapterId;
      if (!chapterId) {
        throw new Error('Chapter creation failed.');
      }

      const createdChapter = {
        id: chapterId,
        title: result?.data?.title || normalizedTitle,
        order: result?.data?.order || newOrder,
        pagesSummary: [],
        createdAt: new Date(),
        ownerId: user.uid
      };

      setChapters(prev => [...prev, createdChapter].sort((a, b) => compareOrder(a.order, b.order)));
      setExpandedChapters(prev => {
        const next = new Set(prev);
        next.add(chapterId);
        return next;
      });
      setPages([]);
      setSelectedChapterId(chapterId);
      navigateToChapter(chapterId);
      setNewChapterTitle('');
      toast({ title: 'Chapter created' });
    } catch (error) {
      console.error('Failed to create chapter:', error);
      toast({
        title: 'Error',
        description: error?.message || 'Failed to create chapter.',
        variant: 'destructive',
      });
    } finally {
      isCreatingChapterRef.current = false;
      setIsCreatingChapter(false);
    }
  };

  return {
    title: newChapterTitle,
    setTitle: setNewChapterTitle,
    isCreating: isCreatingChapter,
    create: handleCreateChapter,
  };
};
