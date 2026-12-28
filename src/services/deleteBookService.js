import { collection, doc, getDoc, getDocs, updateDoc, writeBatch } from 'firebase/firestore';
import { firestore } from '@/lib/firebase';

/** Deletes a book with its chapters and pages, then takes it off the list of the user `uid`. */
export const deleteBook = async ({ bookId, uid }) => {
  // Get all chapters for this book
  const chaptersRef = collection(firestore, 'books', bookId, 'chapters');
  const chaptersSnap = await getDocs(chaptersRef);

  const batch = writeBatch(firestore);
  const storagePathsToDelete = [];

  // Process each chapter
  for (const chapterDoc of chaptersSnap.docs) {
    const chapterId = chapterDoc.id;

    // Get all pages for this chapter
    const pagesRef = collection(firestore, 'books', bookId, 'chapters', chapterId, 'pages');
    const pagesSnap = await getDocs(pagesRef);

    // Process each page and collect media storage paths
    for (const pageDoc of pagesSnap.docs) {
      const pageData = pageDoc.data();
      if (pageData.media && pageData.media.length > 0) {
        pageData.media.forEach(mediaItem => {
          if (mediaItem.storagePath) {
            storagePathsToDelete.push(mediaItem.storagePath);
          }
        });
      }
      // Add page to batch delete
      batch.delete(pageDoc.ref);
    }

    // Add chapter to batch delete
    batch.delete(chapterDoc.ref);
  }

  // Delete the main book document
  const bookRef = doc(firestore, 'books', bookId);
  batch.delete(bookRef);

  // Commit all Firestore deletions
  await batch.commit();

  // Remove book from user's accessibleBookIds (keep albums/media intact)
  if (uid) {
    try {
      const userRef = doc(firestore, 'users', uid);
      const userDoc = await getDoc(userRef);

      if (userDoc.exists()) {
        const userData = userDoc.data();
        let accessibleBookIds = userData.accessibleBookIds || [];

        // Remove book from accessibleBookIds (handle both old and new formats)
        accessibleBookIds = accessibleBookIds.filter(item => {
          if (typeof item === 'string') {
            return item !== bookId;
          }
          return item.bookId !== bookId;
        });

        await updateDoc(userRef, {
          accessibleBookIds,
        });
      }
    } catch (error) {
      console.warn('Failed to update user document after book deletion:', error);
      // Don't fail the whole operation if user update fails
    }
  }
};
