import { useState } from 'react';
import { collection, doc, getDoc, getDocs, updateDoc, writeBatch } from 'firebase/firestore';
import { useToast } from '@/components/ui/use-toast';
import { useAuth } from '@/context/AuthContext';
import { firestore } from '@/lib/firebase';

/** Deletes a book with its chapters and pages, then takes it off the user's list. */
export const useDeleteBook = ({ bookId, title, onDeleted }) => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [isDeleting, setIsDeleting] = useState(false);

  const deleteBook = async () => {
    setIsDeleting(true);

    try {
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
      if (user) {
        try {
          const userRef = doc(firestore, 'users', user.uid);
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

      toast({
        title: 'Book Deleted',
        description: `"${title}" and all its content have been permanently deleted.`,
      });

      // Notify parent component to refresh the list
      if (onDeleted) {
        onDeleted(bookId);
      }

    } catch (error) {
      console.error('Error deleting book:', error);
      toast({
        title: 'Delete Error',
        description: 'Failed to delete the book. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsDeleting(false);
    }
  };

  return { isDeleting, deleteBook };
};
