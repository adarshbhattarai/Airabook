import { useEffect, useState } from 'react';
import { collection, getDocs, orderBy, query } from 'firebase/firestore';
import { useToast } from '@/components/ui/use-toast';
import { firestore } from '@/lib/firebase';
import { executeAccountFile } from '@/services/accountFilesService';

/** The "Create or add to a book" form of one file. `startExecute(file)` opens it. */
export default function useFileToBook({ accountId, accessibleBooks, onStarted }) {
  const { toast } = useToast();
  const [executeFile, setExecuteFile] = useState(null);
  const [destinationType, setDestinationType] = useState('NEW_BOOK');
  const [newBookTitle, setNewBookTitle] = useState('');
  const [sourceLanguage, setSourceLanguage] = useState('en');
  const [translateToEnglish, setTranslateToEnglish] = useState(false);
  const [selectedBookId, setSelectedBookId] = useState('');
  const [selectedChapterId, setSelectedChapterId] = useState('');
  const [chapters, setChapters] = useState([]);
  const [chaptersLoading, setChaptersLoading] = useState(false);
  const [chaptersError, setChaptersError] = useState('');
  const [chapterAttempt, setChapterAttempt] = useState(0);
  const [executing, setExecuting] = useState(false);
  const [executeError, setExecuteError] = useState('');

  useEffect(() => { setExecuteFile(null); }, [accountId]);

  useEffect(() => {
    let cancelled = false;
    setSelectedChapterId('');
    setChapters([]);
    setChaptersError('');
    if (!executeFile || destinationType !== 'EXISTING_BOOK' || !selectedBookId) {
      setChaptersLoading(false);
      return undefined;
    }
    setChaptersLoading(true);
    getDocs(query(collection(firestore, 'books', selectedBookId, 'chapters'), orderBy('order')))
      .then((snapshot) => {
        if (!cancelled) setChapters(snapshot.docs.map((item) => ({ id: item.id, title: item.data().title || 'Untitled chapter' })));
      })
      .catch(() => { if (!cancelled) setChaptersError('Could not load chapters. Try again.'); })
      .finally(() => { if (!cancelled) setChaptersLoading(false); });
    return () => { cancelled = true; };
  }, [executeFile?.id, selectedBookId, destinationType, chapterAttempt]);

  const startExecute = (file) => {
    setExecuteFile(file);
    setDestinationType('NEW_BOOK');
    setSourceLanguage('en');
    setTranslateToEnglish(false);
    setNewBookTitle(file.name.replace(/\.[^.]+$/, '').trim());
    setSelectedBookId(accessibleBooks[0]?.bookId || '');
    setExecuteError('');
  };

  const submitExecute = async (event) => {
    event.preventDefault();
    if (!executeFile) return;
    const destination = destinationType === 'NEW_BOOK'
      ? { type: 'NEW_BOOK', title: newBookTitle.trim() }
      : { type: 'EXISTING_BOOK', bookId: selectedBookId, placement: selectedChapterId ? 'EXISTING_CHAPTER' : 'NEW_CHAPTER', ...(selectedChapterId ? { chapterId: selectedChapterId } : {}) };
    if (destinationType === 'NEW_BOOK' && !destination.title) {
      setExecuteError('Enter a title for the new book.');
      return;
    }
    if (destinationType !== 'NEW_BOOK' && !accessibleBooks.some((book) => book.bookId === destination.bookId)) {
      setExecuteError('Choose a book to add this document to.');
      return;
    }

    if (destinationType === 'EXISTING_BOOK' && chaptersLoading) return;
    if (destinationType === 'EXISTING_BOOK' && selectedChapterId && !chapters.some((chapter) => chapter.id === selectedChapterId)) {
      setExecuteError('Choose a chapter from the selected book.');
      return;
    }
    setExecuting(true);
    setExecuteError('');
    try {
      const result = await executeAccountFile({ accountId, fileId: executeFile.id, documentType: executeFile.documentType, destination, translation: { enabled: translateToEnglish, sourceLanguage, targetLanguage: translateToEnglish ? 'en' : null } });
      const execution = result?.execution || result?.data?.execution || result?.data || result;
      const executionId = execution?.executionId || execution?.id;
      toast({
        title: 'Document processing started',
        description: executionId ? `The job was queued (${executionId}).` : 'The document was queued for book processing.',
      });
      setExecuteFile(null);
      onStarted();
    } catch (err) {
      setExecuteError([404, 405, 501].includes(err?.status) ? 'Book creation is not available on the backend yet.' : err?.message || 'Could not start document processing.');
    } finally {
      setExecuting(false);
    }
  };

  return {
    executeFile, setExecuteFile, startExecute, submitExecute, executing, executeError, setExecuteError,
    destinationType, setDestinationType, newBookTitle, setNewBookTitle, sourceLanguage, setSourceLanguage,
    translateToEnglish, setTranslateToEnglish, selectedBookId, setSelectedBookId, selectedChapterId, setSelectedChapterId,
    chapters, chaptersLoading, chaptersError, setChapterAttempt,
  };
}
