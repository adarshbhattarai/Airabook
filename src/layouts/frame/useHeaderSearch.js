import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, getDocs, limit, orderBy, query } from 'firebase/firestore';
import { useAuth } from '@/context/AuthContext';
import { firestore } from '@/lib/firebase';

// Searches the titles of the user's books, chapters and pages as they type.
const useHeaderSearch = () => {
  const { appUser } = useAuth();
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchLoading, setIsSearchLoading] = useState(false);
  const [showSearchResults, setShowSearchResults] = useState(false);
  const [searchResults, setSearchResults] = useState({ books: [], chapters: [], pages: [] });
  const searchBoxRef = useRef(null);
  const chapterCacheRef = useRef(new Map());
  const searchTimeoutRef = useRef(null);
  const searchRunRef = useRef(0);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target)) {
        setShowSearchResults(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const normalizeBooks = () => {
    const items = Array.isArray(appUser?.accessibleBookIds) ? appUser.accessibleBookIds : [];
    return items.map((item) => {
      if (typeof item === 'string') {
        return { bookId: item, title: 'Untitled Book' };
      }
      return {
        bookId: item.bookId,
        title: item.title || item.babyName || 'Untitled Book',
      };
    }).filter((item) => !!item.bookId);
  };

  const fetchBookChapters = async (bookId) => {
    if (!bookId) return [];
    if (chapterCacheRef.current.has(bookId)) {
      return chapterCacheRef.current.get(bookId) || [];
    }

    const chaptersRef = collection(firestore, 'books', bookId, 'chapters');
    let chapterDocs = [];

    try {
      const snapshot = await getDocs(query(chaptersRef, orderBy('order', 'asc'), limit(100)));
      chapterDocs = snapshot.docs;
    } catch (_) {
      const fallback = await getDocs(chaptersRef);
      chapterDocs = fallback.docs;
    }

    const chapters = chapterDocs.map((docItem) => {
      const data = docItem.data() || {};
      return {
        id: docItem.id,
        title: data.title || 'Untitled Chapter',
        pagesSummary: Array.isArray(data.pagesSummary) ? data.pagesSummary : [],
      };
    });

    chapterCacheRef.current.set(bookId, chapters);
    return chapters;
  };

  const executeSearch = async (rawQuery) => {
    const queryText = rawQuery.trim().toLowerCase();
    if (queryText.length < 2) {
      setSearchResults({ books: [], chapters: [], pages: [] });
      setIsSearchLoading(false);
      return;
    }

    const runId = ++searchRunRef.current;
    setIsSearchLoading(true);

    const books = normalizeBooks();
    const bookMatches = books
      .filter((book) => (book.title || '').toLowerCase().includes(queryText))
      .slice(0, 6)
      .map((book) => ({
        id: book.bookId,
        title: book.title,
      }));

    const booksToScan = books.slice(0, 25);
    const chapterAndPageResults = await Promise.all(
      booksToScan.map(async (book) => {
        const chapters = await fetchBookChapters(book.bookId);
        const chapterMatches = chapters
          .filter((chapter) => (chapter.title || '').toLowerCase().includes(queryText))
          .map((chapter) => ({
            id: chapter.id,
            title: chapter.title,
            bookId: book.bookId,
            bookTitle: book.title,
          }));
        const pageMatches = chapters.flatMap((chapter) => (
          (chapter.pagesSummary || [])
            .map((pageSummary) => ({
              pageId: pageSummary?.pageId,
              title: ((pageSummary?.pageName || '').trim() || pageSummary?.shortNote || 'Untitled Page'),
              chapterId: chapter.id,
              chapterTitle: chapter.title,
              bookId: book.bookId,
              bookTitle: book.title,
            }))
            .filter((page) => !!page.pageId && (page.title || '').toLowerCase().includes(queryText))
        ));
        return { chapterMatches, pageMatches };
      })
    );
    const chapterMatches = chapterAndPageResults.flatMap((result) => result.chapterMatches).slice(0, 8);
    const pageMatches = chapterAndPageResults.flatMap((result) => result.pageMatches).slice(0, 10);

    if (runId !== searchRunRef.current) return;
    setSearchResults({
      books: bookMatches,
      chapters: chapterMatches,
      pages: pageMatches,
    });
    setIsSearchLoading(false);
  };


  useEffect(() => {
    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current);
    }

    if (!searchQuery.trim()) {
      setSearchResults({ books: [], chapters: [], pages: [] });
      setIsSearchLoading(false);
      return;
    }

    searchTimeoutRef.current = setTimeout(() => {
      executeSearch(searchQuery);
    }, 250);

    return () => {
      if (searchTimeoutRef.current) {
        clearTimeout(searchTimeoutRef.current);
      }
    };
  }, [searchQuery, appUser]);

  const openBook = (bookId) => {
    if (!bookId) return;
    setShowSearchResults(false);
    setSearchQuery('');
    navigate(`/book/${bookId}`);
  };

  const openChapter = (bookId, chapterId) => {
    if (!bookId || !chapterId) return;
    setShowSearchResults(false);
    setSearchQuery('');
    navigate(`/book/${bookId}?chapter=${encodeURIComponent(chapterId)}`);
  };

  const openPage = (bookId, chapterId, pageId) => {
    if (!bookId || !chapterId || !pageId) return;
    setShowSearchResults(false);
    setSearchQuery('');
    navigate(`/book/${bookId}?chapter=${encodeURIComponent(chapterId)}&page=${encodeURIComponent(pageId)}`);
  };

  const handleSearch = (e) => {
    e.preventDefault();
    const firstResult = searchResults.books[0]
      || searchResults.chapters[0]
      || searchResults.pages[0];
    if (!firstResult) return;
    if (searchResults.books[0]?.id === firstResult.id) {
      openBook(firstResult.id);
      return;
    }
    if (searchResults.chapters[0]?.id === firstResult.id && firstResult.bookId) {
      openChapter(firstResult.bookId, firstResult.id);
      return;
    }
    openPage(firstResult.bookId, firstResult.chapterId, firstResult.pageId);
  };

  return {
    searchBoxRef, searchQuery, setSearchQuery, isSearchLoading, searchResults,
    showSearchResults, setShowSearchResults, openBook, openChapter, openPage, handleSearch,
  };
};

export default useHeaderSearch;
