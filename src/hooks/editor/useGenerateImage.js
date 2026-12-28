import { useEffect, useRef, useState } from 'react';
import { httpsCallable } from 'firebase/functions';
import { useToast } from '@/components/ui/use-toast';
import { functions } from '@/lib/firebase';
import { stripHtml } from '@/lib/pageUtils';

export const useGenerateImage = ({
  bookId,
  chapterId,
  page,
  quillRef,
  readOnly,
  ensurePersistedPageForMedia,
  getCurrentHTML,
}) => {
  const { toast } = useToast();
  const [genImgOpen, setGenImgOpen] = useState(false);
  const [genImgPrompt, setGenImgPrompt] = useState('');
  const [genImgUseContext, setGenImgUseContext] = useState(true);
  const [genImgLoading, setGenImgLoading] = useState(false);
  const genImgInputRef = useRef(null);

  useEffect(() => {
    if (!genImgOpen) return undefined;
    const raf = requestAnimationFrame(() => {
      genImgInputRef.current?.focus();
    });
    return () => cancelAnimationFrame(raf);
  }, [genImgOpen]);

  const openGenImagePrompt = () => {
    if (readOnly) return;
    quillRef.current?.saveCursorPosition?.();
    setGenImgPrompt('');
    setGenImgUseContext(true);
    setGenImgOpen(true);
  };

  const closeGenImagePrompt = () => {
    setGenImgOpen(false);
    setGenImgPrompt('');
  };

  const submitGenImagePrompt = async () => {
    if (readOnly) return;
    if (genImgLoading) return;
    if (!ensurePersistedPageForMedia()) return;
    const prompt = genImgPrompt.trim();
    if (!prompt) {
      toast({ title: 'Add a prompt', description: 'Describe the image you want to generate.', variant: 'warning' });
      return;
    }

    setGenImgLoading(true);
    try {
      let pageContext = '';
      if (genImgUseContext) {
        const currentHtml = await getCurrentHTML();
        pageContext = stripHtml(currentHtml || '');
      }

      const generateImageFn = httpsCallable(functions, 'generateImage');
      const response = await generateImageFn({
        prompt,
        useContext: genImgUseContext,
        bookId,
        chapterId,
        pageId: page.id,
        pageContext,
      });

      const data = response?.data || {};
      const mediaData = {
        url: data.url,
        storagePath: data.storagePath,
        name: data.name || 'Generated image',
        albumId: data.albumId || bookId,
        type: 'image',
        mimeType: data.mimeType || 'image/png',
        source: 'generated',
      };

      if (mediaData.url && mediaData.storagePath && quillRef.current?.insertMediaBlocks) {
        quillRef.current.insertMediaBlocks([mediaData]);
      }

      toast({
        title: 'Image generated',
        description: genImgUseContext ? 'Added to the page using your text as context.' : 'Added to the page.',
      });
    } catch (error) {
      console.error('AI image generation failed:', error);
      toast({
        title: 'Generation failed',
        description: error?.message || 'Could not generate the image. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setGenImgLoading(false);
      setGenImgOpen(false);
      setGenImgPrompt('');
      setGenImgUseContext(true);
    }
  };

  return {
    genImgOpen,
    genImgPrompt,
    setGenImgPrompt,
    genImgUseContext,
    setGenImgUseContext,
    genImgLoading,
    genImgInputRef,
    openGenImagePrompt,
    closeGenImagePrompt,
    submitGenImagePrompt,
  };
};
