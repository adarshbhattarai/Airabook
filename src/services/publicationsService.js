import {
  collection, doc, getDoc, getDocs, limit, orderBy, query, startAfter, where,
} from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { firestore, functions } from '@/lib/firebase';

// Published books and movies are read straight from Firestore, where each card or page costs one
// read. Everything that changes them goes through Cloud Functions (functions/publications.js).

export const PUBLICATIONS_PAGE_SIZE = 9;

const partId = (number) => String(number).padStart(4, '0');

/** One page of the dashboard list, newest first. One extra document tells whether more follow. */
export const listPublications = async ({ kind = 'all', cursor = null } = {}) => {
  const snapshot = await getDocs(query(
    collection(firestore, 'publications'),
    ...(kind === 'all' ? [] : [where('kind', '==', kind)]),
    orderBy('publishedAt', 'desc'),
    ...(cursor ? [startAfter(cursor)] : []),
    limit(PUBLICATIONS_PAGE_SIZE + 1),
  ));
  const shown = snapshot.docs.slice(0, PUBLICATIONS_PAGE_SIZE);
  return {
    items: shown.map((item) => ({ id: item.id, ...item.data() })),
    nextCursor: snapshot.docs.length > PUBLICATIONS_PAGE_SIZE ? shown[shown.length - 1] : null,
  };
};

export const getPublication = async (id) => {
  const snapshot = await getDoc(doc(firestore, 'publications', id));
  return snapshot.exists() ? { id: snapshot.id, ...snapshot.data() } : null;
};

const partsRef = ({ id, versionId }) => collection(firestore, 'publications', id, 'versions', versionId, 'parts');

// An update writes a new version and deletes the old one, so a missing part means that this copy was
// replaced or made private while it was open.
const replacedError = () => Object.assign(new Error('This version is no longer available.'), { replaced: true });

/** One page of a published book, counted from 1. */
export const getPublicationPage = async (publication, number) => {
  const snapshot = await getDoc(doc(partsRef(publication), partId(number)));
  if (!snapshot.exists()) throw replacedError();
  return snapshot.data();
};

/** Every clip of a published movie, in playing order. */
export const listPublicationClips = async (publication) => {
  const snapshot = await getDocs(query(partsRef(publication), orderBy('index'), limit(500)));
  if (snapshot.size < publication.partCount) throw replacedError();
  return snapshot.docs.map((item) => item.data());
};

const call = (name) => async (payload) => (await httpsCallable(functions, name)(payload)).data;

export const getPublishOptions = call('getPublishOptions');
export const publishToDashboard = call('publishToDashboard');
export const unpublishFromDashboard = call('unpublishFromDashboard');
