import { useCallback, useEffect, useState } from 'react';
import { collection, getDocs, orderBy, query } from 'firebase/firestore';
import { firestore } from '@/lib/firebase';
import { getPageTitle } from '@/lib/movieClips';

/** The chapters of a book with their pages, in book order. */
export function useBookStructure(bookId) {
  const [bookStructure, setBookStructure] = useState([]);
  const [loadingStructure, setLoadingStructure] = useState(false);
  const [structureError, setStructureError] = useState('');

  const loadBookStructure = useCallback(async (id, signal) => {
    if (!id) {
      setBookStructure([]);
      return;
    }

    setBookStructure([]);
    setLoadingStructure(true);
    setStructureError('');
    try {
      const chaptersSnap = await getDocs(query(collection(firestore, 'books', id, 'chapters'), orderBy('order')));
      const chapters = await Promise.all(chaptersSnap.docs.map(async (chapterDoc, index) => {
        const chapterData = chapterDoc.data() || {};
        const pagesSnap = await getDocs(query(
          collection(firestore, 'books', id, 'chapters', chapterDoc.id, 'pages'),
          orderBy('order'),
        ));

        return {
          id: chapterDoc.id,
          title: chapterData.title || chapterData.name || `Chapter ${index + 1}`,
          order: chapterData.order ?? index,
          pages: pagesSnap.docs.map((pageDoc, pageIndex) => {
            const pageData = pageDoc.data() || {};
            return {
              id: pageDoc.id,
              chapterId: chapterDoc.id,
              order: pageData.order ?? pageIndex,
              title: getPageTitle(pageData),
              shortNote: pageData.shortNote || '',
              note: pageData.note || '',
              pageName: pageData.pageName || '',
              type: pageData.type || '',
              content: pageData.content || null,
              media: Array.isArray(pageData.media) ? pageData.media : [],
              embeddedMedia: Array.isArray(pageData.embeddedMedia) ? pageData.embeddedMedia : [],
            };
          }),
        };
      }));

      if (!signal.aborted) setBookStructure(chapters);
    } catch (loadError) {
      if (signal.aborted) return;
      setBookStructure([]);
      setStructureError(loadError.message || 'Could not load pages for this book.');
    } finally {
      if (!signal.aborted) setLoadingStructure(false);
    }
  }, []);

  useEffect(() => {
    if (!bookId) {
      setBookStructure([]);
      return undefined;
    }
    const controller = new AbortController();
    loadBookStructure(bookId, controller.signal);
    return () => controller.abort();
  }, [bookId, loadBookStructure]);

  return { bookStructure, loadingStructure, structureError };
}
