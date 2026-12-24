import { collection, getDocs, orderBy, query } from 'firebase/firestore';
import { firestore } from '@/lib/firebase';

const stripHtml = (value = '') => String(value).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

export const listBookChapters = async (bookId) => {
  const chapters = await getDocs(query(collection(firestore, 'books', bookId, 'chapters'), orderBy('order')));
  return chapters.docs.map((chapter, index) => ({
    id: chapter.id,
    title: chapter.data().title || chapter.data().name || `Chapter ${index + 1}`,
  }));
};

/** Every page of a book in reading order, with the title to show for it. */
export const listBookPages = async (bookId) => {
  const chapters = await listBookChapters(bookId);
  const pages = await Promise.all(chapters.map(async (chapter) => {
    const found = await getDocs(query(
      collection(firestore, 'books', bookId, 'chapters', chapter.id, 'pages'),
      orderBy('order'),
    ));
    return found.docs.map((page, index) => {
      const data = page.data();
      return {
        id: page.id,
        chapterId: chapter.id,
        chapterTitle: chapter.title,
        title: data.pageName || data.title || stripHtml(data.note).slice(0, 72) || `Page ${index + 1}`,
      };
    });
  }));
  return pages.flat();
};
