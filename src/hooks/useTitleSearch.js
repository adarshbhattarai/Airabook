import { useEffect, useRef, useState } from 'react';
import { collection, getDocs, limit, orderBy, query } from 'firebase/firestore';
import { useAuth } from '@/context/AuthContext';
import { usePendingDeletion } from '@/context/PendingDeletionContext';
import { firestore } from '@/lib/firebase';

const EMPTY = { books: [], chapters: [], pages: [] };
export const MIN_SEARCH_LENGTH = 2;

/**
 * Searches the titles of the user's books, chapters and pages while `searchQuery` is typed.
 * `pending` is true until the results belong to the current text.
 */
export const useTitleSearch = (searchQuery) => {
  const { appUser } = useAuth();
  const { hiddenBookIds } = usePendingDeletion();
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [results, setResults] = useState(EMPTY);
  const [settledQuery, setSettledQuery] = useState('');
  const [attempt, setAttempt] = useState(0);
  const chapterCache = useRef(new Map());
  const run = useRef(0);

  const accessibleBooks = () => {
    const items = Array.isArray(appUser?.accessibleBookIds) ? appUser.accessibleBookIds : [];
    return items.map((item) => (typeof item === 'string'
      ? { bookId: item, title: 'Untitled Book' }
      : { bookId: item.bookId, title: item.title || item.babyName || 'Untitled Book', coverImage: item.coverImage || item.coverImageUrl }
    )).filter((item) => !!item.bookId && !hiddenBookIds.has(item.bookId));
  };

  const fetchBookChapters = async (bookId) => {
    if (chapterCache.current.has(bookId)) return chapterCache.current.get(bookId) || [];

    const chaptersRef = collection(firestore, 'books', bookId, 'chapters');
    let chapterDocs;
    try {
      chapterDocs = (await getDocs(query(chaptersRef, orderBy('order', 'asc'), limit(100)))).docs;
    } catch (_) {
      chapterDocs = (await getDocs(chaptersRef)).docs;
    }

    const chapters = chapterDocs.map((docItem) => {
      const data = docItem.data() || {};
      return {
        id: docItem.id,
        title: data.title || 'Untitled Chapter',
        pagesSummary: Array.isArray(data.pagesSummary) ? data.pagesSummary : [],
      };
    });
    chapterCache.current.set(bookId, chapters);
    return chapters;
  };

  const search = async (queryText) => {
    const books = accessibleBooks();
    const matches = (title) => (title || '').toLowerCase().includes(queryText);
    const found = await Promise.all(books.slice(0, 25).map(async (book) => {
      const chapters = await fetchBookChapters(book.bookId);
      return {
        chapters: chapters.filter((chapter) => matches(chapter.title))
          .map((chapter) => ({ id: chapter.id, title: chapter.title, bookId: book.bookId, bookTitle: book.title })),
        pages: chapters.flatMap((chapter) => chapter.pagesSummary.map((pageSummary) => ({
          pageId: pageSummary?.pageId,
          title: (pageSummary?.pageName || '').trim() || pageSummary?.shortNote || 'Untitled Page',
          chapterId: chapter.id,
          chapterTitle: chapter.title,
          bookId: book.bookId,
          bookTitle: book.title,
        })).filter((page) => !!page.pageId && matches(page.title))),
      };
    }));
    return {
      books: books.filter((book) => matches(book.title)).slice(0, 6).map((book) => ({ id: book.bookId, title: book.title, coverImage: book.coverImage })),
      chapters: found.flatMap((result) => result.chapters).slice(0, 8),
      pages: found.flatMap((result) => result.pages).slice(0, 10),
    };
  };

  const text = searchQuery.trim().toLowerCase();
  useEffect(() => {
    const runId = ++run.current;
    setFailed(false);
    if (text.length < MIN_SEARCH_LENGTH) {
      setResults(EMPTY);
      setLoading(false);
      setSettledQuery(text);
      return undefined;
    }

    const timeout = setTimeout(async () => {
      setLoading(true);
      let found = EMPTY;
      let searchFailed = false;
      try {
        found = await search(text);
      } catch (error) {
        console.error('Title search failed:', error);
        searchFailed = true;
      }
      if (runId !== run.current) return;
      setResults(found);
      setFailed(searchFailed);
      setLoading(false);
      setSettledQuery(text);
    }, 250);
    return () => clearTimeout(timeout);
  }, [text, appUser, attempt, hiddenBookIds]);

  return { results, loading, failed, pending: settledQuery !== text, retry: () => setAttempt((value) => value + 1) };
};

export default useTitleSearch;
