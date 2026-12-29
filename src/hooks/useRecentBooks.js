import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import { usePendingDeletion } from '@/context/PendingDeletionContext';
import { newestBooks, toLibraryBook } from '@/lib/libraryBooks';
import { LIBRARY_BOOKS_KEY } from '@/lib/queryKeys';
import { fetchRecentBooks } from '@/services/libraryBooksService';

const COUNT = 3;

/** The books a user owns or co-authors that were edited last, newest first. */
export const useRecentBooks = ({ enabled = true } = {}) => {
  const { user, appUser } = useAuth();
  const { hiddenBookIds } = usePendingDeletion();
  const uid = user?.uid;
  const query = useQuery({
    queryKey: [LIBRARY_BOOKS_KEY, uid, 'recent'],
    queryFn: () => fetchRecentBooks({ uid }),
    enabled: enabled && !!uid,
    retry: 1,
    staleTime: 0,
    refetchOnWindowFocus: false,
  });

  const books = useMemo(() => {
    // Only books still on the user's list, so one just deleted or no longer shared is gone at once.
    const accessEntries = new Map((appUser?.accessibleBookIds || []).map((entry) => [entry?.bookId || entry, entry]));
    return newestBooks((query.data || [])
      .filter(({ id }) => accessEntries.has(id) && !hiddenBookIds.has(id))
      .map(({ id, data }) => toLibraryBook(id, data, accessEntries.get(id))), COUNT);
  }, [query.data, appUser?.accessibleBookIds, hiddenBookIds]);

  return { books, loading: query.isPending };
};

export default useRecentBooks;
