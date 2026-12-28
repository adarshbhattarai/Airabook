import { useRef, useState } from 'react';
import { httpsCallable } from 'firebase/functions';
import { useToast } from '@/components/ui/use-toast';
import { pageTemplates } from '@/constants/pageTemplates';
import { functions } from '@/lib/firebase';
import { compareOrder, focusWithRetry, upsertPageById, upsertPageSummaryById } from '@/lib/bookPages';
import { getMidpointString, getNewOrderBetween, stripHtml } from '@/lib/pageUtils';

export const useAddPage = ({
  bookId,
  book,
  pages,
  setPages,
  setChapters,
  setPageDrafts,
  selectedChapterId,
  setSelectedPageId,
  setViewMode,
  canEdit,
  readOnlyRoute,
  pageRefs,
  scrollToPage,
}) => {
  const { toast } = useToast();
  const [isAddingPage, setIsAddingPage] = useState(false);
  const isAddingPageRef = useRef(false);

  const getLocalTodayDate = () => {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const getTemplateDefaultContent = (templateType) => {
    if (!templateType) return null;
    const template = pageTemplates[templateType];
    if (!template?.defaults) return null;
    const defaults = { ...template.defaults };
    if (Object.prototype.hasOwnProperty.call(defaults, 'date') && !defaults.date) {
      defaults.date = getLocalTodayDate();
    }
    return defaults;
  };

  const handleAddPage = async (saveImmediately = true, overflowContent = '', insertAfterPageId = null) => {
    if (!canEdit || readOnlyRoute) {
      toast({
        title: 'Permission Denied',
        description: 'You do not have permission to add pages in read mode.',
        variant: 'destructive',
      });
      return;
    }
    if (!selectedChapterId) return;
    if (isAddingPageRef.current) return;
    isAddingPageRef.current = true;
    setIsAddingPage(true);

    try {
      const orderedPages = [...pages].sort((a, b) => compareOrder(a.order, b.order));
      const insertAfterIndex = insertAfterPageId
        ? orderedPages.findIndex((pageItem) => pageItem.id === insertAfterPageId)
        : -1;
      const isInsertAfterKnownPage = insertAfterIndex >= 0;

      let newOrder;
      if (isInsertAfterKnownPage) {
        const beforeOrder = orderedPages[insertAfterIndex]?.order;
        const afterOrder = orderedPages[insertAfterIndex + 1]?.order;
        newOrder = getNewOrderBetween(beforeOrder, afterOrder);
      } else {
        newOrder = getMidpointString(orderedPages[orderedPages.length - 1]?.order);
      }

      const anchorPage = isInsertAfterKnownPage ? orderedPages[insertAfterIndex] : null;
      const templateType = book?.templateType || anchorPage?.type || orderedPages[orderedPages.length - 1]?.type || null;
      const template = templateType ? pageTemplates[templateType] : null;
      const templateContent = getTemplateDefaultContent(templateType);
      const noteToSave = template ? '' : overflowContent;
      const plain = stripHtml(overflowContent);
      const templateShortNote = (templateContent?.title || '').trim() || 'Untitled Page';
      const shortNote = template
        ? templateShortNote
        : (plain ? plain.substring(0, 40) + (plain.length > 40 ? '...' : '') : 'Untitled Page');

      if (!saveImmediately) {
        const tempId = `temp_${Date.now()}`;
        const newPage = {
          id: tempId,
          chapterId: selectedChapterId,
          note: noteToSave,
          media: [],
          embeddedMedia: [],
          order: newOrder,
          ...(template ? {
            type: template.type,
            templateVersion: template.templateVersion,
            content: templateContent,
            theme: template.theme,
          } : {}),
        };

        // Update local state immediately
        setPages((prev) => upsertPageById(prev, newPage));
        setViewMode('pages');
        setSelectedPageId(tempId);
        setPageDrafts(prev => ({
          ...prev,
          [tempId]: template
            ? { templateContent: templateContent || {}, updatedAt: Date.now() }
            : { blocks: [], updatedAt: Date.now() }
        }));

        // Update sidebar
        const newPageSummary = {
          pageId: tempId,
          pageName: '',
          shortNote,
          order: newOrder
        };

        setChapters((prev) => prev.map((chapterItem) => (
          chapterItem.id === selectedChapterId
            ? {
              ...chapterItem,
              pagesSummary: upsertPageSummaryById(chapterItem.pagesSummary || [], newPageSummary)
            }
            : chapterItem
        )));

        toast({ title: 'New Page Added', description: overflowContent ? 'Content has been moved to the new page.' : 'A new page has been added.' });

        // UX: Scroll and focus on the new draft page
        setTimeout(() => {
          if (scrollToPage(tempId, 'smooth')) {
            pageRefs.current[tempId]?.focus?.();
          }
        }, 50);
        return;
      }

      const createPageFn = httpsCallable(functions, 'createPage');
      const result = await createPageFn({
        bookId,
        chapterId: selectedChapterId,
        note: noteToSave,
        media: [],
        embeddedMedia: [],
        order: newOrder,
        ...(template ? {
          type: template.type,
          templateVersion: template.templateVersion,
          content: templateContent,
          theme: template.theme,
          pageName: (templateContent?.title || '').trim(),
        } : {}),
      });

      const persistedPage = result?.data?.page;
      if (!persistedPage?.id) {
        throw new Error('Page was created but no page ID was returned.');
      }

      const createdPage = {
        id: persistedPage.id,
        chapterId: selectedChapterId,
        note: persistedPage.note ?? noteToSave,
        media: Array.isArray(persistedPage.media) ? persistedPage.media : [],
        embeddedMedia: Array.isArray(persistedPage.embeddedMedia) ? persistedPage.embeddedMedia : [],
        order: persistedPage.order || newOrder,
        pageName: persistedPage.pageName || '',
        shortNote,
        ...(template ? {
          type: persistedPage.type || template.type,
          templateVersion: persistedPage.templateVersion || template.templateVersion,
          content: persistedPage.content || templateContent,
          theme: persistedPage.theme || template.theme,
        } : {}),
      };

      setPages((prev) => upsertPageById(prev, createdPage));
      setChapters((prev) => prev.map((chapterItem) => (
        chapterItem.id === selectedChapterId
          ? {
            ...chapterItem,
            pagesSummary: upsertPageSummaryById(chapterItem.pagesSummary || [], {
              pageId: createdPage.id,
              pageName: createdPage.pageName || '',
              shortNote,
              order: createdPage.order,
            })
          }
          : chapterItem
      )));

      setViewMode('pages');
      setSelectedPageId(createdPage.id);
      toast({ title: 'New Page Added', description: overflowContent ? 'Content has been moved to the new page.' : 'Page created and saved.' });
      setTimeout(() => {
        scrollToPage(createdPage.id, 'smooth');
        focusWithRetry(pageRefs, createdPage.id, 'start');
      }, 60);

    } catch (error) {
      console.error('Error creating page:', error);
      toast({
        title: 'Error',
        description: error.message || 'Failed to create page. Please try again.',
        variant: 'destructive'
      });
    } finally {
      isAddingPageRef.current = false;
      setIsAddingPage(false);
    }
  };

  return {
    isAddingPage,
    handleAddPage,
  };
};
