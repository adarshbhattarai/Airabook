import { useState } from 'react';
import { useToast } from '@/components/ui/use-toast';
import { stripHtml, textToHtml } from '@/lib/pageUtils';
import { pageBlockApiService } from '@/services/pageBlockApiService';

export const useReflectionRewrite = ({
  bookId,
  chapterId,
  page,
  readOnly,
  isTemplatePage,
  maxChars,
  countPlainTextChars,
  getContent,
  handleTemplateChange,
}) => {
  const { toast } = useToast();
  const [reflectionRewritePrompts, setReflectionRewritePrompts] = useState({
    dadNotes: 'Improve clarity',
    momNotes: 'Improve clarity',
  });
  const [rewriteBusyField, setRewriteBusyField] = useState('');
  const [saveBusyField, setSaveBusyField] = useState('');
  const [blockRewritePreviewOpen, setBlockRewritePreviewOpen] = useState(false);
  const [blockRewritePreviewText, setBlockRewritePreviewText] = useState('');
  const [blockRewriteTargetField, setBlockRewriteTargetField] = useState('');
  const [blockRewriteTargetBlockId, setBlockRewriteTargetBlockId] = useState('');
  const [blockRewriteActions, setBlockRewriteActions] = useState(['insert', 'replace', 'discard']);

  const handleReflectionRewritePromptChange = (field, value) => {
    if (!field) return;
    setReflectionRewritePrompts((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  const normalizeSuggestedHtml = (content) => {
    const raw = String(content || '').trim();
    if (!raw) return '';
    if (/<[a-z][\s\S]*>/i.test(raw)) {
      return raw;
    }
    return textToHtml(raw);
  };

  const getReflectionFieldLabel = (field) => {
    if (field === 'dadNotes') return 'Dad reflection';
    if (field === 'momNotes') return 'Mom reflection';
    return 'Reflection';
  };

  const getReflectionBlockId = (field) => `legacy-${field}`;
  const buildSectionPayload = (field, options = {}) => {
    const {
      blockId = getReflectionBlockId(field),
      html = '',
      text = '',
      rewritePrompt = '',
      action = 'replace',
    } = options;
    const plainText = String(text || stripHtml(html || '')).trim();
    const sectionItem = {
      blockId,
      section: field,
      field,
      name: field,
      type: 'text',
      content: html || plainText,
      value: plainText,
      text: plainText,
      ...(rewritePrompt ? { prompt: rewritePrompt } : {}),
    };
    return {
      bookId,
      chapterId,
      pageId: page.id,
      action,
      pageText: plainText,
      ...(rewritePrompt ? { rewritePrompt } : {}),
      section: [field],
      sections: [sectionItem],
    };
  };

  const extractRewriteResult = (responseData, field) => {
    const payload = responseData?.data || responseData || {};
    const blocks = Array.isArray(payload?.blocks) ? payload.blocks : [];
    const matchedBlock = blocks.find((item) => {
      const key = item?.section || item?.field || item?.name;
      return key === field;
    }) || blocks[0];

    const rewritten = String(
      matchedBlock?.rewrittenText
      || payload?.rewrittenText
      || ''
    ).trim();
    const actions = Array.isArray(matchedBlock?.actions)
      ? matchedBlock.actions
      : (Array.isArray(payload?.actions) ? payload.actions : ['insert', 'replace', 'discard']);
    const blockId = String(matchedBlock?.blockId || getReflectionBlockId(field)).trim();

    return { rewritten, actions, blockId };
  };

  const closeBlockRewritePreview = () => {
    setBlockRewritePreviewOpen(false);
    setBlockRewritePreviewText('');
    setBlockRewriteTargetField('');
    setBlockRewriteTargetBlockId('');
    setBlockRewriteActions(['insert', 'replace', 'discard']);
  };

  const applyBlockRewrite = async (mode = 'discard') => {
    const targetField = blockRewriteTargetField;
    if (!targetField) {
      closeBlockRewritePreview();
      return;
    }
    if (mode === 'discard') {
      closeBlockRewritePreview();
      toast({
        title: 'Rewrite discarded',
        description: 'No changes were saved.',
      });
      return;
    }
    if (saveBusyField || rewriteBusyField) return;

    const contentSource = getContent();
    const existingHtml = String(contentSource?.[targetField] || '');
    const nextSuggestionHtml = normalizeSuggestedHtml(blockRewritePreviewText);
    const nextSuggestionText = stripHtml(nextSuggestionHtml || '');
    if (mode !== 'discard' && !nextSuggestionText) {
      closeBlockRewritePreview();
      return;
    }

    const fieldLabel = getReflectionFieldLabel(targetField);
    try {
      setSaveBusyField(targetField);
      const payload = buildSectionPayload(targetField, {
        blockId: blockRewriteTargetBlockId || getReflectionBlockId(targetField),
        html: nextSuggestionHtml,
        text: nextSuggestionText,
        action: mode,
      });
      const response = await pageBlockApiService.savePageBlocks(payload);

      if (mode === 'replace' || mode === 'insert') {
        let mergedHtml = nextSuggestionHtml;
        if (mode === 'insert') {
          mergedHtml = stripHtml(existingHtml)
            ? `${existingHtml}<p><br></p>${nextSuggestionHtml}`
            : nextSuggestionHtml;
        }
        handleTemplateChange({
          ...contentSource,
          [targetField]: mergedHtml,
        });
      }

      const backendMessage = response?.data?.message || response?.message || '';
      toast({
        title: mode === 'discard' ? 'Rewrite discarded' : (mode === 'insert' ? 'Rewrite inserted' : 'Rewrite replaced'),
        description: backendMessage || `${fieldLabel} updated.`,
      });
      closeBlockRewritePreview();
    } catch (error) {
      console.error('Reflection apply failed:', error);
      toast({
        title: 'Save failed',
        description: error?.message || `Could not apply rewrite to ${fieldLabel.toLowerCase()}.`,
        variant: 'destructive',
      });
    } finally {
      setSaveBusyField('');
    }
  };

  const rewriteReflectionField = async (field, promptText = '') => {
    if (!field || readOnly) return;
    if (rewriteBusyField || saveBusyField) return;
    if (page.id.startsWith('temp_')) {
      toast({
        title: 'Save page first',
        description: 'Please save this page first so block rewrite can be linked to a page id.',
        variant: 'warning',
      });
      return;
    }

    const contentSource = getContent();
    const originalHtml = String(contentSource?.[field] || '').trim();
    const originalText = stripHtml(originalHtml || '');
    if (!originalText) {
      toast({
        title: 'Nothing to rewrite',
        description: 'Please write some reflection text first.',
        variant: 'warning',
      });
      return;
    }

    const basePrompt = String(promptText || '').trim() || 'Improve clarity';
    const fieldLabel = getReflectionFieldLabel(field);
    const scopedPrompt = `Rewrite this ${fieldLabel}. Keep voice and intent unless asked otherwise. ${basePrompt}`;

    setRewriteBusyField(field);
    try {
      const payload = buildSectionPayload(field, {
        blockId: getReflectionBlockId(field),
        html: originalHtml,
        text: originalText,
        rewritePrompt: scopedPrompt,
      });
      const response = await pageBlockApiService.rewritePageBlock(payload);
      const { rewritten, actions, blockId } = extractRewriteResult(response, field);
      if (!rewritten) {
        throw new Error('No rewritten text was returned.');
      }

      setBlockRewriteTargetField(field);
      setBlockRewritePreviewText(rewritten);
      setBlockRewriteTargetBlockId(blockId || getReflectionBlockId(field));
      setBlockRewriteActions(Array.isArray(actions) && actions.length > 0 ? actions : ['insert', 'replace', 'discard']);
      setBlockRewritePreviewOpen(true);
    } catch (error) {
      console.error('Reflection rewrite failed:', error);
      toast({
        title: 'Rewrite failed',
        description: error?.message || 'Could not rewrite reflection.',
        variant: 'destructive',
      });
    } finally {
      setRewriteBusyField('');
    }
  };

  const saveReflectionField = async (field) => {
    if (!field || readOnly || !isTemplatePage) return false;
    if (saveBusyField || rewriteBusyField) return false;
    if (page.id.startsWith('temp_')) {
      toast({
        title: 'Save page first',
        description: 'Please save this page first so block save can be linked to a page id.',
        variant: 'warning',
      });
      return false;
    }

    const fieldLabel = getReflectionFieldLabel(field);
    const contentSource = getContent();
    const fieldHtml = String(contentSource?.[field] || '');
    const fieldText = stripHtml(fieldHtml || '');
    const isReflectionField = field === 'dadNotes' || field === 'momNotes';
    if (isReflectionField && countPlainTextChars(fieldHtml) > maxChars) {
      toast({
        title: 'Character limit exceeded',
        description: `${fieldLabel} must be ${maxChars} characters or fewer before saving.`,
        variant: 'destructive',
      });
      return false;
    }
    try {
      setSaveBusyField(field);
      const payload = buildSectionPayload(field, {
        blockId: getReflectionBlockId(field),
        html: fieldHtml,
        text: fieldText,
        action: 'replace',
      });
      await pageBlockApiService.savePageBlocks(payload);
      toast({
        title: 'Reflection saved',
        description: `${fieldLabel} saved.`,
      });
      return true;
    } catch (error) {
      console.error('Reflection save failed:', error);
      toast({
        title: 'Save failed',
        description: error?.message || `Could not save ${fieldLabel.toLowerCase()}.`,
        variant: 'destructive',
      });
      return false;
    } finally {
      setSaveBusyField('');
    }
  };

  return {
    reflectionRewritePrompts,
    handleReflectionRewritePromptChange,
    rewriteBusyField,
    saveBusyField,
    blockRewritePreviewOpen,
    setBlockRewritePreviewOpen,
    blockRewritePreviewText,
    blockRewriteActions,
    closeBlockRewritePreview,
    applyBlockRewrite,
    rewriteReflectionField,
    saveReflectionField,
  };
};
