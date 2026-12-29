import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTitleSearch } from '@/hooks/useTitleSearch';
import { bookPath } from '@/lib/bookPath';

// The search box of the header: finds titles while typing and opens the picked one.
const useHeaderSearch = () => {
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState('');
  const [showSearchResults, setShowSearchResults] = useState(false);
  const { results: searchResults, loading: isSearchLoading, failed: searchFailed } = useTitleSearch(searchQuery);
  const searchBoxRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target)) {
        setShowSearchResults(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const open = (...target) => {
    if (target.some((id) => !id)) return;
    setShowSearchResults(false);
    setSearchQuery('');
    navigate(bookPath(...target));
  };
  const openBook = (bookId) => open(bookId);
  const openChapter = (bookId, chapterId) => open(bookId, chapterId);
  const openPage = (bookId, chapterId, pageId) => open(bookId, chapterId, pageId);

  // Enter opens the first result.
  const handleSearch = (e) => {
    e.preventDefault();
    const { books: [book], chapters: [chapter], pages: [page] } = searchResults;
    if (book) openBook(book.id);
    else if (chapter) openChapter(chapter.bookId, chapter.id);
    else if (page) openPage(page.bookId, page.chapterId, page.pageId);
  };

  return {
    searchBoxRef, searchQuery, setSearchQuery, isSearchLoading, searchFailed, searchResults,
    showSearchResults, setShowSearchResults, openBook, openChapter, openPage, handleSearch,
  };
};

export default useHeaderSearch;
