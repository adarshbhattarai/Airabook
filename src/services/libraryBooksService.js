import {
  FieldPath,
  collection,
  documentId,
  getCountFromServer,
  getDocs,
  limit,
  orderBy,
  query,
  startAfter,
  where,
} from 'firebase/firestore';
import { firestore } from '@/lib/firebase';
import { isMovieBook } from '@/lib/libraryBooks';

const membershipFilter = (scope, uid) => (scope === 'shared'
  ? where(new FieldPath('members', uid), '==', 'Co-author')
  : where('ownerId', '==', uid));

const countBooks = async (...constraints) => (
  (await getCountFromServer(query(collection(firestore, 'books'), ...constraints))).data().count
);

/**
 * Own books are listed by last edit. Two cases fall back to document ID order, so that no book is
 * ever missing from the library: a book without `updatedAt` (Firestore leaves it out of a query
 * ordered by that field), and the composite index still being built after a deploy.
 * Shared books always use document ID order: the filter names the member's own field, and a
 * composite index cannot cover a field name that differs for every user.
 */
const chooseOrder = async (scope, filter, total) => {
  if (scope === 'shared') return 'id';
  try {
    return (await countBooks(filter, orderBy('updatedAt', 'desc'))) === total ? 'updatedAt' : 'id';
  } catch (error) {
    if (error?.code !== 'failed-precondition') throw error;
    return 'id';
  }
};

/**
 * Reads up to `count` books in the given order. Firestore cannot ask for documents without a field, so the hidden
 * books of movies made from an idea are read and left out, and more are read in their place.
 */
const readBooks = async ({ constraints, count, movies, after = null }) => {
  const docs = [];
  let last = after;
  let more = true;
  while (more && docs.length < count) {
    const wanted = count - docs.length;
    const snapshot = await getDocs(query(
      collection(firestore, 'books'), ...constraints, ...(last ? [startAfter(last)] : []), limit(wanted),
    ));
    docs.push(...snapshot.docs.filter((bookDoc) => movies || !isMovieBook(bookDoc.data())));
    last = snapshot.docs[snapshot.size - 1] || last;
    more = snapshot.size === wanted;
  }
  return { docs, last };
};

/**
 * Reads one page of the books a user owns (`owned`) or co-authors (`shared`). With `movies`, own movies made
 * from an idea are listed among them. Pass the returned `cursor` to read the next page; it is null after the last one.
 */
export const fetchLibraryBooksPage = async ({ uid, scope, pageSize, movies = false, cursor = null }) => {
  const filter = membershipFilter(scope, uid);
  let total = cursor?.total;
  let order = cursor?.order;
  if (!cursor) {
    const [stored, hidden] = await Promise.all([
      countBooks(filter),
      // Nobody can share the book of such a movie, so only own ones have to be taken off.
      scope === 'owned' && !movies ? countBooks(filter, where('kind', '==', 'MOVIE')) : 0,
    ]);
    total = stored - hidden;
    if (total <= 0) return { docs: [], total: 0, cursor: null };
    order = await chooseOrder(scope, filter, stored);
  }

  const { docs, last } = await readBooks({
    constraints: [filter, order === 'updatedAt' ? orderBy('updatedAt', 'desc') : orderBy(documentId())],
    count: pageSize,
    movies,
    after: cursor?.after,
  });
  const read = (cursor?.read || 0) + docs.length;
  return {
    docs: docs.map((bookDoc) => ({ id: bookDoc.id, data: bookDoc.data() })),
    total,
    cursor: docs.length === pageSize && read < total ? { after: last, order, total, read } : null,
  };
};

/**
 * Reads the books a user may have edited last: a few of their own, newest first, and books shared with
 * them. Shared books come without an order (see above), so more of them are read.
 */
export const fetchRecentBooks = async ({ uid }) => {
  const read = async (count, ...constraints) => (await readBooks({ constraints, count })).docs;
  const owned = membershipFilter('owned', uid);
  const ownedByDate = async () => {
    try {
      const newest = await read(5, owned, orderBy('updatedAt', 'desc'));
      if (newest.length) return newest;
    } catch (error) {
      if (error?.code !== 'failed-precondition') throw error;
    }
    return read(20, owned);
  };
  const snapshots = await Promise.all([ownedByDate(), read(20, membershipFilter('shared', uid))]);
  return snapshots.flat().map((bookDoc) => ({ id: bookDoc.id, data: bookDoc.data() }));
};
