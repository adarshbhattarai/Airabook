import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useLocation } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import UndoMessages from '@/components/undo/UndoMessages';
import { useToast } from '@/components/ui/use-toast';
import { useAuth } from '@/context/AuthContext';
import { LIBRARY_BOOKS_KEY } from '@/lib/queryKeys';
import { deleteBook } from '@/services/deleteBookService';
import { getPreferredWorkspaceId, subscribeToPreferredWorkspace } from '@/services/workspaceSelection';

const nothingPending = { hiddenBookIds: new Set(), requestBookDeletion: () => {} };
const PendingDeletionContext = createContext(nothingPending);
export const usePendingDeletion = () => useContext(PendingDeletionContext);

/**
 * Deletes books a few seconds after the user asked, so it can be undone. Until then a book is only
 * hidden: closing the tab, signing out or changing workspace deletes nothing. It sits above the routes,
 * so moving through the app neither loses a deletion nor runs it twice.
 */
export const PendingDeletionProvider = ({ children }) => {
  const { user } = useAuth();
  const uid = user?.uid;
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { pathname } = useLocation();
  // Switching between two organizations changes only the query of the address, so follow the workspace itself.
  const workspaceId = useSyncExternalStore(subscribeToPreferredWorkspace, () => getPreferredWorkspaceId(uid));
  // Books waiting for their time to run out. A book stays in `hidden` while and after it is deleted.
  const [waiting, setWaiting] = useState([]);
  const [hidden, setHidden] = useState(() => new Set());
  const waitingRef = useRef(waiting);
  waitingRef.current = waiting;
  const lastDeletion = useRef(Promise.resolve());

  /** Takes a book out of the waiting list. Only the first caller gets it, so it is deleted or kept once. */
  const claim = useCallback((bookId) => {
    const book = waitingRef.current.find((item) => item.bookId === bookId);
    if (!book) return null;
    waitingRef.current = waitingRef.current.filter((item) => item !== book);
    setWaiting(waitingRef.current);
    return book;
  }, []);

  const show = useCallback((bookId) => setHidden((ids) => new Set([...ids].filter((id) => id !== bookId))), []);

  const requestBookDeletion = useCallback(({ bookId, title, movie = false }) => {
    if (waitingRef.current.some((item) => item.bookId === bookId)) return;
    waitingRef.current = [...waitingRef.current, { bookId, title, movie, workspaceId: getPreferredWorkspaceId(uid) }];
    setWaiting(waitingRef.current);
    setHidden((ids) => new Set(ids).add(bookId));
  }, [uid]);

  const undo = useCallback((bookId) => { if (claim(bookId)) show(bookId); }, [claim, show]);

  const finish = useCallback(async (bookId) => {
    const book = claim(bookId);
    if (!book) return;
    try {
      // One at a time: each deletion rewrites the user's book list.
      const deletion = lastDeletion.current.catch(() => {}).then(() => deleteBook({ bookId, uid }));
      lastDeletion.current = deletion;
      await deletion;
      toast({ title: book.movie ? 'Movie deleted' : 'Book Deleted', description: `"${book.title}" and all its content have been permanently deleted.` });
      queryClient.invalidateQueries({ queryKey: [LIBRARY_BOOKS_KEY] });
    } catch (error) {
      console.error('Error deleting book:', error);
      show(bookId);
      toast({ title: 'Delete Error', description: `Failed to delete the ${book.movie ? 'movie' : 'book'}. Please try again.`, variant: 'destructive' });
    }
  }, [claim, queryClient, show, toast, uid]);

  // Another workspace, or opening the book or movie itself, keeps it.
  useEffect(() => {
    const openBookId = pathname.match(/^\/(?:book|movies)\/([^/]+)/)?.[1];
    const kept = waitingRef.current.filter((book) => (
      book.workspaceId !== workspaceId || pathname.startsWith('/admin') || book.bookId === openBookId
    ));
    if (!kept.length) return;
    kept.forEach((book) => undo(book.bookId));
    toast({ title: kept.length === 1 ? `“${kept[0].title}” was not deleted` : `${kept.length} items were not deleted` });
  }, [pathname, toast, undo, workspaceId]);

  const value = useMemo(() => ({ hiddenBookIds: hidden, requestBookDeletion }), [hidden, requestBookDeletion]);
  return (
    <PendingDeletionContext.Provider value={value}>
      {children}
      <UndoMessages items={waiting} onUndo={undo} onTimeUp={finish} />
    </PendingDeletionContext.Provider>
  );
};
