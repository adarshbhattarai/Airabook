import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { functions, auth, storage } from '@/lib/firebase';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { httpsCallable } from 'firebase/functions';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/components/ui/use-toast';
import { useWorkspace } from '@/context/WorkspaceContext';
import {
  executeAccountFile, getAccountFileExecution, getAccountFileValidationError, importAccountFileFromUrl, uploadAccountFile,
} from '@/services/accountFilesService';
import { ensureStorageUploadAuth, getStorageUploadDebugContext, logStorageUploadFailure } from '@/lib/storageUpload';

const PDF_POLL_MS = 3000;
const PDF_POLL_MAX_MS = 15 * 60 * 1000;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** The Create a new book form: its answers, and creating the book or importing it from a PDF. */
const useCreateBook = () => {
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [creationType, setCreationType] = useState(0); // 0 = auto-generate, 1 = start blank
  const [promptMode, setPromptMode] = useState(false); // false = baby journal, true = custom prompt
  const [prompt, setPrompt] = useState('');
  const [layoutMode, setLayoutMode] = useState('standard'); // 'standard', 'a4', 'scrapbook'
  const [coverImageFile, setCoverImageFile] = useState(null);
  const [coverImagePreview, setCoverImagePreview] = useState(null);
  const [loading, setLoading] = useState(false);
  const [pdfSource, setPdfSource] = useState('file'); // 'file' | 'link'
  const [pdfFile, setPdfFile] = useState(null);
  const [pdfUrl, setPdfUrl] = useState('');
  const [pdfNepali, setPdfNepali] = useState(false);
  const [pdfStatus, setPdfStatus] = useState('');
  const workspace = useWorkspace();
  const accountId = workspace?.account?.id || workspace?.personalAccount?.id || '';
  const { user } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();

  const handleImageChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) { // 5MB limit
        toast({ title: "Error", description: "Image size should be less than 5MB.", variant: "destructive" });
        return;
      }
      setCoverImageFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setCoverImagePreview(reader.result);
      };
      reader.readAsDataURL(file);
    }
  };

  const removeImage = () => {
    setCoverImageFile(null);
    setCoverImagePreview(null);
  };

  const handlePdfChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const problem = getAccountFileValidationError(file);
    if (problem || !file.name.toLowerCase().endsWith('.pdf')) {
      toast({ title: "Error", description: problem || 'Choose a PDF file.', variant: "destructive" });
      e.target.value = '';
      return;
    }
    setPdfFile(file);
  };

  const handlePdfImport = async () => {
    if (!accountId) {
      toast({ title: "Error", description: "Select a workspace before importing a PDF.", variant: "destructive" });
      return;
    }
    if (pdfSource === 'file' ? !pdfFile : !pdfUrl.trim()) {
      toast({ title: "Error", description: pdfSource === 'file' ? "Choose a PDF to upload." : "Paste a link to a PDF.", variant: "destructive" });
      return;
    }
    setLoading(true);
    try {
      setPdfStatus(pdfSource === 'file' ? 'Uploading your PDF…' : 'Downloading the PDF…');
      const stored = pdfSource === 'file'
        ? await uploadAccountFile({ accountId, file: pdfFile, scope: 'library' })
        : await importAccountFileFromUrl({ accountId, url: pdfUrl, scope: 'library' });
      setPdfStatus('Queued. Reading pages…');
      const queued = await executeAccountFile({
        accountId,
        fileId: stored.id,
        documentType: 'PDF',
        destination: { type: 'NEW_BOOK', title: title.trim() },
        translation: { enabled: pdfNepali, sourceLanguage: pdfNepali ? 'ne' : 'en', targetLanguage: pdfNepali ? 'en' : null },
      });
      const started = queued?.data || queued;
      const executionId = started?.executionId || started?.id;
      if (!executionId) throw new Error('The import did not return a job id.');
      const deadline = Date.now() + PDF_POLL_MAX_MS;
      while (Date.now() < deadline) {
        await sleep(PDF_POLL_MS);
        const execution = await getAccountFileExecution({ accountId, fileId: stored.id, executionId });
        const status = String(execution?.status || '').toUpperCase();
        if (status === 'COMPLETED' && execution?.resultBookId) {
          toast({ title: "Book created", description: `"${title.trim()}" was built from your PDF.` });
          navigate(`/book/${execution.resultBookId}`);
          return;
        }
        if (status === 'FAILED') {
          throw new Error(`The PDF could not be turned into a book${execution?.errorCode ? ` (${execution.errorCode})` : ''}.`);
        }
        setPdfStatus(`${status === 'EXTRACTING' ? 'Reading pages' : status === 'WRITING' ? 'Writing pages' : 'Working'}… ${execution?.progress ?? 0}%`);
      }
      toast({ title: "Still working", description: "Large PDFs can take a while. The book will appear in your books list when it finishes." });
      navigate('/books');
    } catch (error) {
      toast({ title: "Error", description: error?.message || 'Could not import the PDF.', variant: "destructive" });
    } finally {
      setLoading(false);
      setPdfStatus('');
    }
  };

  const handleCreateBook = async (e) => {
    e.preventDefault();
    console.log("🚀 CreateBook: Starting book creation process");
    console.log("👤 User:", user ? user.uid : "No user");
    console.log("📝 Book title:", title);
    console.log("🔧 Creation type:", creationType);

    if (!title.trim()) {
      toast({ title: "Error", description: "Book title cannot be empty.", variant: "destructive" });
      return;
    }

    if (creationType === 2) {
      await handlePdfImport();
      return;
    }

    // Validate prompt if prompt mode is enabled
    if (creationType === 0 && promptMode && !prompt.trim()) {
      toast({ title: "Error", description: "Please provide a prompt or disable prompt mode.", variant: "destructive" });
      return;
    }

    if (creationType === 0 && promptMode && prompt.length > 500) {
      toast({ title: "Error", description: "Prompt cannot exceed 500 characters.", variant: "destructive" });
      return;
    }

    if (!user) {
      toast({ title: "Error", description: "You must be logged in to create a book.", variant: "destructive" });
      return;
    }

    setLoading(true);

    try {
      console.log("📞 CreateBook: Calling Firebase function...");
      // console.log("🔧 Functions instance:", functions);
      // console.log("🌐 Functions region:", functions.app.options.region);
      //
      // // Debug: Check current user and token
      // console.log("🔐 Current Firebase User:", auth.currentUser);
      // console.log("🔐 User UID:", auth.currentUser?.uid);
      // console.log("🔐 User Email:", auth.currentUser?.email);

      // Force refresh the ID token
      const idToken = await auth.currentUser.getIdToken(true);
      console.log("🎫 Fresh ID Token obtained:", idToken ? "Token exists" : "No token");
      console.log("🎫 Token length:", idToken?.length);

      let coverImageUrl = null;
      if (coverImageFile) {
        const filename = `${Date.now()}_${coverImageFile.name}`;
        const storagePath = `${user.uid}/covers/${filename}`;
        try {
          const storageRef = ref(storage, storagePath);
          await ensureStorageUploadAuth({
            storagePath,
            uploadSource: 'create_book_cover',
          });
          console.log("📤 Uploading cover image...");
          const snapshot = await uploadBytes(storageRef, coverImageFile);
          coverImageUrl = await getDownloadURL(snapshot.ref);
          console.log("✅ Cover image uploaded:", coverImageUrl);
        } catch (uploadError) {
          logStorageUploadFailure({
            error: uploadError,
            storagePath,
            file: coverImageFile,
            uploadSource: 'create_book_cover',
            userUid: user?.uid || '',
            extra: await getStorageUploadDebugContext(),
          });
          console.error("❌ Error uploading cover image:", uploadError);
          toast({ title: "Warning", description: "Failed to upload cover image. Book will be created without it.", variant: "destructive" });
          // Continue without cover image
        }
      }

      const createBookFunction = httpsCallable(functions, 'createBook');
      console.log("✅ CreateBook: Function reference created");

      const payload = {
        title: title,
        subtitle: subtitle.trim() || undefined,
        creationType: creationType,
        promptMode: creationType === 0 ? promptMode : false,
        prompt: (creationType === 0 && promptMode && prompt.trim()) ? prompt : undefined,
        coverImageUrl: coverImageUrl,
        layoutMode
      };
      console.log("📦 CreateBook: Payload:", payload);

      const functionStartTime = performance.now();
      const result = await createBookFunction(payload);
      const functionEndTime = performance.now();
      console.log("✅ CreateBook: Function call successful, result:", result);
      console.log(`⏱️ Function call took: ${(functionEndTime - functionStartTime).toFixed(2)}ms`);

      const bookId = result.data.bookId;
      if (!bookId) {
        throw new Error("Function did not return a book ID.");
      }

      // Navigate immediately with prefetched data to avoid slow Firestore queries
      const navStartTime = performance.now();
      console.log("🚀 Navigating to book detail page with prefetched data...");

      const navState = {
        prefetchedBook: {
          id: bookId,
          babyName: title.trim(), // Ensure this matches BookDetail expectation
          subtitle: subtitle.trim() || null,
          titleLower: title.trim().toLowerCase(),
          description: result.data.description,
          chapterCount: result.data.chaptersCount || 0,
          ownerId: user.uid,
          isPublic: false,
          coverImageUrl: coverImageUrl,
          createdAt: new Date().toISOString(),
          ownerId: user.uid, // Ensure isOwner check passes in BookDetail
          members: { [user.uid]: 'Owner' }, // Important for permission checks
          layoutMode,
          templateType: creationType === 0 && !promptMode ? 'babyJournalPage' : null
        },
        prefetchedChapters: (result.data.chapters || []).map(ch => ({
          id: ch.id,
          title: ch.title,
          order: ch.order,
          pagesSummary: [], // CRITICAL: Initialize so sidebar renders immediately
          ownerId: user.uid
        })),
        skipFetch: true,
      };

      console.log("📦 Navigation State:", navState);

      navigate(`/book/${bookId}`, {
        state: navState
      });
      const navEndTime = performance.now();
      console.log(`⏱️ Navigation took: ${(navEndTime - navStartTime).toFixed(2)}ms`);

      // Show toast after navigation
      toast({
        title: "Book created",
        description: `"${title}" has been successfully created.`,
      });

    } catch (error) {
      console.error("❌ CreateBook: Error creating book via function:", error);
      console.error("❌ CreateBook: Error code:", error.code);
      console.error("❌ CreateBook: Error message:", error.message);
      console.error("❌ CreateBook: Error details:", error.details);

      toast({
        title: "Error",
        description: `Book could not be created: ${error.message}`,
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  return {
    title, setTitle, subtitle, setSubtitle,
    creationType, setCreationType, promptMode, setPromptMode, prompt, setPrompt,
    layoutMode, setLayoutMode,
    coverImagePreview, handleImageChange, removeImage,
    pdfSource, setPdfSource, pdfFile, handlePdfChange, pdfUrl, setPdfUrl, pdfNepali, setPdfNepali, pdfStatus,
    loading, handleCreateBook,
  };
};

export default useCreateBook;
