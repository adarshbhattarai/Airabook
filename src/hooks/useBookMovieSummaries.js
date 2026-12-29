import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import { listBookVideoSummaries } from '@/services/videoJobsService';
import { anyMovieInProgress } from '@/lib/bookMovie';

/**
 * Movie status for a list of books, loaded with one Spring call. Returns a map of bookId to summary.
 * Polls every 15 seconds while a clip is being made, and not at all otherwise.
 */
export const useBookMovieSummaries = (bookIds) => {
  const { user } = useAuth();
  const ids = useMemo(() => [...new Set((bookIds || []).filter(Boolean))].sort(), [bookIds]);
  const query = useQuery({
    queryKey: ['book-movie-summaries', user?.uid, ids],
    queryFn: ({ signal }) => listBookVideoSummaries(ids, { signal }),
    enabled: !!user?.uid && ids.length > 0,
    staleTime: 30_000,
    retry: 1,
    refetchOnWindowFocus: false,
    refetchInterval: ({ state }) => (anyMovieInProgress(state.data) ? 15_000 : false),
  });
  return { summaries: query.data || {}, loading: query.isLoading, error: query.error };
};

export default useBookMovieSummaries;
