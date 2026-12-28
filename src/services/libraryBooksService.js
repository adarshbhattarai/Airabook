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
 * Reads one page of the books a user owns (`owned`) or co-authors (`shared`).
 * Pass the returned `cursor` to read the next page; it is null after the last one.
 */
export const fetchLibraryBooksPage = async ({ uid, scope, pageSize, cursor = null }) => {
  const filter = membershipFilter(scope, uid);
  let total = cursor?.total;
  let order = cursor?.order;
  if (!cursor) {
    total = await countBooks(filter);
    if (total === 0) return { docs: [], total, cursor: null };
    order = await chooseOrder(scope, filter, total);
  }

  const snapshot = await getDocs(query(
    collection(firestore, 'books'),
    filter,
    order === 'updatedAt' ? orderBy('updatedAt', 'desc') : orderBy(documentId()),
    ...(cursor ? [startAfter(cursor.after)] : []),
    limit(pageSize),
  ));
  const read = (cursor?.read || 0) + snapshot.size;
  return {
    docs: snapshot.docs.map((bookDoc) => ({ id: bookDoc.id, data: bookDoc.data() })),
    total,
    cursor: snapshot.size === pageSize && read < total
      ? { after: snapshot.docs[snapshot.docs.length - 1], order, total, read }
      : null,
  };
};

/**
 * Reads the books a user may have edited last: a few of their own, newest first, and books shared with
 * them. Shared books come without an order (see above), so more of them are read.
 */
export const fetchRecentBooks = async ({ uid }) => {
  const read = async (...constraints) => getDocs(query(collection(firestore, 'books'), ...constraints));
  const owned = membershipFilter('owned', uid);
  const ownedByDate = async () => {
    try {
      const newest = await read(owned, orderBy('updatedAt', 'desc'), limit(5));
      if (!newest.empty) return newest;
    } catch (error) {
      if (error?.code !== 'failed-precondition') throw error;
    }
    return read(owned, limit(20));
  };
  const snapshots = await Promise.all([ownedByDate(), read(membershipFilter('shared', uid), limit(20))]);
  return snapshots.flatMap((snapshot) => snapshot.docs.map((bookDoc) => ({ id: bookDoc.id, data: bookDoc.data() })));
};
