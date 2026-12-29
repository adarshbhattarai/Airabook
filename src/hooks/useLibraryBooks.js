import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import { fetchLibraryBooksPage } from '@/services/libraryBooksService';
import { usePendingDeletion } from '@/context/PendingDeletionContext';
import { pagerState, toLibraryBook } from '@/lib/libraryBooks';
import { LIBRARY_BOOKS_KEY } from '@/lib/queryKeys';

/**
 * One page at a time of the books a user owns (`owned`) or co-authors (`shared`). Pages already
 * visited come from memory, so going back costs no reads. `movies` also lists own movies made from an idea.
 */
export const useLibraryBooks = ({ scope, pageSize, movies = false }) => {
  const { user, appUser } = useAuth();
  const { hiddenBookIds } = usePendingDeletion();
  const uid = user?.uid;
  const [pageIndex, setPageIndex] = useState(0);

  const query = useInfiniteQuery({
    queryKey: [LIBRARY_BOOKS_KEY, uid, scope, pageSize, movies],
    queryFn: ({ pageParam }) => fetchLibraryBooksPage({ uid, scope, pageSize, movies, cursor: pageParam }),
    initialPageParam: null,
    getNextPageParam: (lastPage) => lastPage.cursor,
    enabled: !!uid,
    retry: 1,
    // Refresh on every visit, so a book just created, shared or edited is there and in order.
    staleTime: 0,
    refetchOnWindowFocus: false,
  });
  const pages = query.data?.pages;
  const loadedPages = pages?.length || 0;

  // Deleting the only book on the last page removes that page.
  useEffect(() => {
    if (loadedPages > 0 && pageIndex >= loadedPages) setPageIndex(loadedPages - 1);
  }, [loadedPages, pageIndex]);

  // The user document is live, so a book gained or lost while the library is open refreshes it.
  const membership = (appUser?.accessibleBookIds || []).map((entry) => entry?.bookId || entry).sort().join('|');
  const lastMembership = useRef(membership);
  const { refetch } = query;
  useEffect(() => {
    if (lastMembership.current === membership) return;
    lastMembership.current = membership;
    if (uid) refetch();
  }, [membership, refetch, uid]);

  const accessEntries = useMemo(() => new Map((appUser?.accessibleBookIds || [])
    .filter((entry) => entry?.bookId)
    .map((entry) => [entry.bookId, entry])), [appUser?.accessibleBookIds]);
  const books = useMemo(
    () => (pages?.[pageIndex]?.docs || []).filter(({ id }) => !hiddenBookIds.has(id)).map(({ id, data }) => toLibraryBook(id, data, accessEntries.get(id))),
    [pages, pageIndex, accessEntries, hiddenBookIds],
  );

  // Books just deleted leave the count at once, but keep their place in the pages until they are gone.
  const total = pages?.[0]?.total ?? null;
  const hiddenCount = (pages || []).flatMap((page) => page.docs).filter(({ id }) => hiddenBookIds.has(id)).length;
  const pager = pagerState({ pageIndex, pageSize, total: total ?? 0 });
  const { fetchNextPage } = query;

  const goNext = useCallback(async () => {
    if (pageIndex + 1 >= loadedPages) {
      const result = await fetchNextPage();
      if (result.isError || (result.data?.pages.length || 0) <= pageIndex + 1) return;
    }
    setPageIndex(pageIndex + 1);
  }, [fetchNextPage, loadedPages, pageIndex]);
  const goPrevious = useCallback(() => setPageIndex((index) => Math.max(0, index - 1)), []);

  return {
    books,
    total: total === null ? null : total - hiddenCount,
    listedTotal: total,
    pageIndex,
    pager,
    goNext,
    goPrevious,
    loading: query.isPending,
    loadingNext: query.isFetchingNextPage,
    nextFailed: query.isFetchNextPageError,
    failed: query.isError && !pages,
    retry: query.refetch,
  };
};

export default useLibraryBooks;
