import { useState } from 'react';
import { httpsCallable } from 'firebase/functions';
import { useToast } from '@/components/ui/use-toast';
import { functions } from '@/lib/firebase';
import { stripHtml } from '@/lib/pageUtils';

export const usePageRewrite = ({
  bookId,
  chapterId,
  page,
  quillRef,
  getCurrentHTML,
  onRequestReflow,
}) => {
  const { toast } = useToast();
  const [aiBusy, setAiBusy] = useState(false);
  // AI preview dialog state
  const [aiPreviewOpen, setAiPreviewOpen] = useState(false);
  const [aiPreviewText, setAiPreviewText] = useState('');
  const [aiStyle, setAiStyle] = useState('Improve clarity');

  // --- AI: callable + preview modal ---
  const callRewrite = async (styleToUse) => {
    if (aiBusy) return;

    const style = String(styleToUse ?? '').trim();
    if (!style) {
      toast({ title: 'Add AI instruction', description: 'Please enter an instruction before rewriting.', variant: 'warning' });
      return;
    }

    const currentContent = await getCurrentHTML();

    const text = stripHtml(currentContent);
    if (!text || !text.trim()) {
      toast({ title: 'Nothing to rewrite', description: 'Please write some text first.', variant: 'warning' });
      return;
    }

    setAiBusy(true);
    try {
      const rewriteFn = httpsCallable(functions, 'rewriteNote');
      const response = await rewriteFn({
        noteText: text,
        prompt: style,
        bookId: bookId,
        chapterId: chapterId,
        pageId: page.id
      });

      const data = response.data;
      if (data.rewritten) {
        setAiPreviewText(data.rewritten);
        setAiPreviewOpen(true);
      } else {
        throw new Error(data.error || 'Unknown error');
      }
    } catch (error) {
      console.error('AI Rewrite error:', error);
      toast({ title: 'Rewrite failed', description: error.message, variant: 'destructive' });
    } finally {
      setAiBusy(false);
    }
  };

  const applyRewrite = async (mode = 'replace') => {
    if (!quillRef.current) return;

    try {
      if (mode === 'replace') {
        if (quillRef.current.setHTML) {
          await quillRef.current.setHTML(aiPreviewText);
        } else {
          toast({ title: 'Error', description: 'Replace not supported in this editor mode.', variant: 'destructive' });
        }
        toast({ title: 'Rewrite Applied', description: 'Your note has been completely updated.' });
      } else if (mode === 'insert') {
        if (quillRef.current.insertHTML) {
          await quillRef.current.insertHTML(aiPreviewText);
          toast({ title: 'Text Inserted', description: 'AI text inserted at cursor.' });
        } else {
          toast({ title: 'Error', description: 'Insert not supported in this editor mode.', variant: 'destructive' });
        }
      }
      onRequestReflow?.(page.id);
    } catch (error) {
      console.error('Error applying rewrite:', error);
      toast({ title: 'Application Failed', description: 'Could not apply changes.', variant: 'destructive' });
    } finally {
      setAiPreviewOpen(false);
    }
  };

  return {
    aiBusy,
    aiStyle,
    setAiStyle,
    aiPreviewOpen,
    setAiPreviewOpen,
    aiPreviewText,
    callRewrite,
    applyRewrite,
  };
};
