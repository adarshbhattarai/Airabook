import { doc, getDoc } from 'firebase/firestore';
import { firestore } from '@/lib/firebase';
import { apiService } from '@/services/ApiService';
import { SERVICE_ENDPOINTS } from '@/config/serviceEndpoints';

const previewPath = (bookId) => SERVICE_ENDPOINTS.spring.paths.bookDeletionPreview
  .replace('{bookId}', encodeURIComponent(bookId));

const KEEP_REASONS = {
  STILL_REFERENCED: 'a chat or another page still uses it',
  USED_BY_ANOTHER_BOOK: 'another book was made from it',
  KNOWLEDGE_GROUP: 'it belongs to a knowledge group',
};

export const describeKeepReason = (reason) => KEEP_REASONS[reason] || 'something else still uses it';

/**
 * What deleting a book will remove, for the confirmation dialog:
 * - media: photo and video counts in the book's Assets Registry album (null when unknown)
 * - files: My files entries from the server, each { fileId, name, action: 'DELETE' | 'KEEP', reason }
 *   (null when the server could not say, so the dialog falls back to a general warning)
 */
export const loadBookDeletionPreview = async (bookId) => {
  const [album, files] = await Promise.all([
    getDoc(doc(firestore, 'albums', bookId))
      .then((snap) => {
        if (!snap.exists()) return { images: 0, videos: 0 };
        const data = snap.data() || {};
        return { images: (data.images || []).length, videos: (data.videos || []).length };
      })
      .catch(() => null),
    apiService.get(previewPath(bookId))
      .then((result) => (Array.isArray(result?.files) ? result.files : []))
      .catch(() => null),
  ]);
  return { media: album, files };
};
