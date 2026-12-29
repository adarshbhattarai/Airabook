import React, { useState, useEffect, useRef, forwardRef, useImperativeHandle } from 'react';
import { functions } from '@/lib/firebase';
import { useToast } from '@/components/ui/use-toast';
import { httpsCallable } from 'firebase/functions';
import BlockEditor from '@/components/BlockEditor';
import ConfirmationModal from '@/components/app/ConfirmationModal';
import AttachedFiles from '@/components/editor/AttachedFiles';
import AttachedMedia from '@/components/editor/AttachedMedia';
import JournalActionBar, { JournalSaveBar } from '@/components/editor/JournalActionBar';
import MediaPickerDialog from '@/components/editor/MediaPickerDialog';
import MediaPreview from '@/components/editor/MediaPreview';
import PageActionBar from '@/components/editor/PageActionBar';
import PageLinks from '@/components/editor/PageLinks';
import RewriteSuggestionDialog from '@/components/editor/RewriteSuggestionDialog';
import UploadProgress from '@/components/editor/UploadProgress';
import { stripHtml, textToHtml } from '@/lib/pageUtils';
import { extractEmbeddedMedia } from '@/lib/pageMedia';
import { buildJournalNote } from '@/lib/journalNote';
import { validatePageContentLimits } from '@/lib/pageContentValidation';
import { useGenerateImage } from '@/hooks/editor/useGenerateImage';
import { useMediaPreview } from '@/hooks/editor/useMediaPreview';
import { usePageFiles } from '@/hooks/editor/usePageFiles';
import { MEDIA_PICKER_CONTEXT_INLINE, MEDIA_PICKER_CONTEXT_TEMPLATE, usePageMedia } from '@/hooks/editor/usePageMedia';
import { usePageRewrite } from '@/hooks/editor/usePageRewrite';
import { useReflectionRewrite } from '@/hooks/editor/useReflectionRewrite';
import GenerateImagePrompt from '@/components/PageEditor/GenerateImagePrompt';
import TemplatePage from '@/components/PageEditor/TemplatePage';
import WritingPageHeader from '@/components/PageEditor/WritingPageHeader';
import { pageTemplates } from '@/constants/pageTemplates';
import { getPageWritingStats } from '@/lib/pageWritingStats';

const PageEditor = forwardRef(({
  bookId,
  chapterId,
  page,
  onPageUpdate,
  onAddPage,
  onNavigate,
  pageIndex,
  totalPages,
  chapterTitle,
  draft,
  onDraftChange,
  onBlocksChange,
  onRequestReflow,
  onUserInput,
  onFocus,
  onReplacePageId,
  onRequestPageDelete,
  onCreateVideo,
  onStartEditing,
  clipPreviewUrl,
  clipStatus,
  clipJobStatus,
  layoutMode = 'standard',
  previousPageName,
  nextPageName,
  standardPageHeightPx,
  lengthGuideTarget = 400,
  onLengthGuideTargetChange,
  readOnly = false,
  canUploadMedia = true,
  canCreateVideo = false,
  creatingVideoJob = false,
}, ref) => {
  const [isSaving, setIsSaving] = useState(false);

  const [limitStatus, setLimitStatus] = useState('ok'); // 'ok', 'warning', 'full'

  const quillRef = useRef(null);
  const { toast } = useToast();
  const pageRootRef = useRef(null);
  const contentMeasureRef = useRef(null);
  const editorContainerRef = useRef(null);

  const pageFiles = usePageFiles({
    bookId, chapterId, page,
  });

  // Track last saved blocks for reconciliation (to detect deleted album images)
  const previousBlocksRef = useRef(null);

  const template = page?.type ? pageTemplates[page.type] : null;
  const isTemplatePage = !!template;
  const isBabyTemplatePage = template?.type === 'babyJournalPage';
  const BABY_REFLECTION_MAX_CHARS = 500;
  const isResponsiveLayout = layoutMode === 'standard';
  const isFlowingWritingPage = isResponsiveLayout && !isTemplatePage;
  const isFlowingJournalPage = isResponsiveLayout && isBabyTemplatePage;
  const writingStats = React.useMemo(() => getPageWritingStats({
    blocks: draft?.blocks,
    html: page.note || '',
  }), [draft?.blocks, page.note]);
  const templateDraft = draft?.templateContent || null;
  const templateMediaDraft = draft?.templateMedia;
  const latestDraftRef = useRef(draft);
  useEffect(() => {
    latestDraftRef.current = draft;
  }, [draft]);
  const templateContent = React.useMemo(() => {
    if (!template) return null;
    const mergedContent = {
      ...(template.defaults || {}),
      ...(page?.content || {}),
      ...(templateDraft || {}),
    };

    // Keep title aligned with existing page name when template title is still unset.
    if (isBabyTemplatePage && !templateDraft) {
      const normalizedTitle = (mergedContent.title || '').trim();
      const normalizedPageName = (page?.pageName || '').trim();
      if (!normalizedTitle && normalizedPageName) {
        mergedContent.title = normalizedPageName;
      }
    }

    return mergedContent;
  }, [template, page?.content, page?.pageName, templateDraft, isBabyTemplatePage]);
  const countPlainTextChars = React.useCallback(
    (rawValue) => stripHtml(String(rawValue || '')).length,
    []
  );
  const babyReflectionLimits = React.useMemo(() => {
    if (!isBabyTemplatePage) {
      return {
        dadCount: 0,
        momCount: 0,
        overLimitFields: [],
        hasOverLimit: false,
      };
    }
    const source = templateDraft || templateContent || template?.defaults || {};
    const dadCount = countPlainTextChars(source?.dadNotes || '');
    const momCount = countPlainTextChars(source?.momNotes || '');
    const overLimitFields = [];
    if (dadCount > BABY_REFLECTION_MAX_CHARS) overLimitFields.push('Dad reflection');
    if (momCount > BABY_REFLECTION_MAX_CHARS) overLimitFields.push('Mom reflection');
    return {
      dadCount,
      momCount,
      overLimitFields,
      hasOverLimit: overLimitFields.length > 0,
    };
  }, [isBabyTemplatePage, templateDraft, templateContent, template?.defaults, countPlainTextChars]);
  const templateMedia = React.useMemo(() => {
    if (!isTemplatePage) return [];

    const sourceMedia = Array.isArray(templateMediaDraft)
      ? templateMediaDraft
      : (Array.isArray(page?.media) ? page.media : []);

    const validMedia = sourceMedia
      .filter((item) => {
        if (!item?.url) return false;
        const mediaType = item?.type || 'image';
        return mediaType === 'image' || mediaType === 'video';
      })
      .slice(0, 5);

    if (validMedia.length > 0) {
      return validMedia;
    }

    if (templateContent?.imageUrl) {
      return [{
        url: templateContent.imageUrl,
        storagePath: templateContent.imageUrl,
        name: 'Legacy image',
        type: 'image',
        isLegacyFallback: true,
      }];
    }

    return [];
  }, [isTemplatePage, page?.media, templateMediaDraft, templateContent?.imageUrl]);
  const mediaList = (isTemplatePage && isBabyTemplatePage) ? templateMedia : (page.media || []);

  const logContentMeasure = React.useCallback((label) => {
    const el = contentMeasureRef.current;
    if (!el) return;
    console.log(`[PageEditor] ${label}`, {
      pageId: page.id,
      scrollTop: el.scrollTop,
      scrollHeight: el.scrollHeight,
      clientHeight: el.clientHeight
    });
  }, [page.id]);

  useEffect(() => {
    const el = contentMeasureRef.current;
    if (!el) return undefined;
    const onScroll = () => {
      logContentMeasure('contentMeasureRef scroll');
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      el.removeEventListener('scroll', onScroll);
    };
  }, [page.id, logContentMeasure]);

  // Helper: Extract metadata from a media block's name prop (image or video)
  const getMediaMetadata = (block) => {
    if (!['image', 'video'].includes(block?.type) || !block?.props?.name) return null;
    try {
      return JSON.parse(block.props.name);
    } catch {
      return null;
    }
  };

  // Helper: Get all media blocks (images and videos) with albumId from a blocks array
  const getAlbumMediaBlocks = (blocks) => {
    if (!Array.isArray(blocks)) return [];
    return blocks
      .filter(b => ['image', 'video'].includes(b?.type))
      .map(b => ({ block: b, metadata: getMediaMetadata(b) }))
      .filter(item => item.metadata?.albumId);
  };

  // Helper: Find deleted album media by comparing previous and current blocks
  const findDeletedAlbumMedia = (prevBlocks, currentBlocks) => {
    const prevAlbumMedia = getAlbumMediaBlocks(prevBlocks);
    const currentAlbumMedia = getAlbumMediaBlocks(currentBlocks);

    // Get storage paths of current media
    const currentPaths = new Set(
      currentAlbumMedia.map(item => item.metadata?.storagePath).filter(Boolean)
    );

    // Find media in previous that are not in current
    return prevAlbumMedia.filter(
      item => item.metadata?.storagePath && !currentPaths.has(item.metadata.storagePath)
    );
  };

  // Untrack deleted album media (images and videos)
  const untrackDeletedAlbumMedia = async (deletedMedia) => {
    for (const item of deletedMedia) {
      const { albumId, storagePath } = item.metadata;
      if (!albumId || !storagePath) continue;

      try {
        const untrackUsage = httpsCallable(functions, 'untrackMediaUsage');
        await untrackUsage({
          albumId,
          storagePath,
          bookId,
          chapterId,
          pageId: page.id
        });
        console.log('Untracked deleted album media:', storagePath);
      } catch (error) {
        console.error('Failed to untrack album image:', error);
      }
    }
  };

  const getCurrentHTML = async () => {
    if (isTemplatePage) {
      return page?.note || '';
    }
    if (quillRef.current?.getHTML) {
      return await quillRef.current.getHTML();
    }
    return page?.note || '';
  };

  const persistTemplateDraft = (partial = {}) => {
    const nextDraft = {
      templateContent: templateDraft || templateContent || template?.defaults || {},
      ...(Array.isArray(templateMediaDraft) ? { templateMedia: templateMediaDraft } : {}),
      ...partial,
      updatedAt: Date.now(),
    };
    onDraftChange?.(page.id, nextDraft);
  };

  const handleTemplateChange = (nextContent) => {
    if (readOnly) return;
    persistTemplateDraft({ templateContent: nextContent });
    onUserInput?.(page.id);
    requestAnimationFrame(updateLimitStatusFromMeasure);
  };

  const reflections = useReflectionRewrite({
    bookId, chapterId, page, readOnly, isTemplatePage, maxChars: BABY_REFLECTION_MAX_CHARS, countPlainTextChars, getContent: () => templateDraft || templateContent || template?.defaults || {}, handleTemplateChange,
  });

  // Initialize previousBlocksRef when content first loads
  useEffect(() => {
    // Only set once when draft blocks first become available
    if (previousBlocksRef.current === null && draft?.blocks) {
      previousBlocksRef.current = [...draft.blocks];
    }
  }, [draft?.blocks]);

  const media = usePageMedia({
    bookId, chapterId, page, onPageUpdate, onUserInput, quillRef, readOnly, canUploadMedia, templateMedia, persistTemplateDraft,
  });
  const imagePrompt = useGenerateImage({
    bookId, chapterId, page, quillRef, readOnly, ensurePersistedPageForMedia: media.ensurePersistedPageForMedia, getCurrentHTML,
  });
  const rewrite = usePageRewrite({
    bookId, chapterId, page, quillRef, getCurrentHTML, onRequestReflow,
  });

  // NOTE: Migration disabled - legacy page.media[] will be displayed in grid format
  // Users can use /media command to add new media as blocks
  // Old media stays in page.media[] and is shown in the legacy media grid below the editor

  // Expose methods to parent via ref (including NEW cursor APIs)
  useImperativeHandle(ref, () => ({
    save: async (options = {}) => {
      return handleSave(options);
    },
    insertAI: async (style) => {
      return rewrite.callRewrite(style);
    },
    hasUnsavedChanges: () => {
      return !!draft;
    },
    getHTML: async () => {
      return await getCurrentHTML();
    },
    // Block APIs
    getBlocks: () => {
      return quillRef.current?.getBlocks?.() || [];
    },
    setBlocks: async (blocks, options = {}) => {
      if (quillRef.current?.setBlocks) {
        await quillRef.current.setBlocks(blocks, options);
      }
    },
    // Measurement APIs
    getContentScrollHeight: () => {
      return contentMeasureRef.current?.scrollHeight ?? 0;
    },
    getContentClientHeight: () => {
      return pageRootRef.current?.clientHeight ?? 0;
    },
    scrollToStart: () => {
      if (contentMeasureRef.current) {
        contentMeasureRef.current.scrollTo({ top: 0, behavior: 'auto' });
        return true;
      }
      return false;
    },
    // Cursor APIs (forwarded from BlockEditor)
    getSelection: () => {
      return quillRef.current?.getSelection?.() || null;
    },
    getActiveBlockId: () => {
      return quillRef.current?.getActiveBlockId?.() || null;
    },
    isCursorInLastBlock: () => {
      return quillRef.current?.isCursorInLastBlock?.() || false;
    },
    isCursorAtEndOfPage: () => {
      return quillRef.current?.isCursorAtEndOfPage?.() || false;
    },
    focusBlock: (blockId, pos = 'start') => {
      return quillRef.current?.focusBlock?.(blockId, pos) || false;
    },
    focusAtStart: () => {
      // Focus the first block at start
      const blocks = quillRef.current?.getBlocks?.() || [];
      if (blocks.length > 0 && blocks[0]?.id) {
        return quillRef.current?.focusBlock?.(blocks[0].id, 'start') || false;
      }
      return quillRef.current?.focus?.() || false;
    },
    focusAtEnd: () => {
      // Focus the last block at end
      const blocks = quillRef.current?.getBlocks?.() || [];
      if (blocks.length > 0 && blocks[blocks.length - 1]?.id) {
        return quillRef.current?.focusBlock?.(blocks[blocks.length - 1].id, 'end') || false;
      }
      return quillRef.current?.focus?.() || false;
    },
    splitActiveBlockAtCursor: () => {
      return quillRef.current?.splitActiveBlockAtCursor?.() || null;
    },
    insertText: (text) => {
      return quillRef.current?.insertText?.(text) || false;
    },
    focus: () => {
      return quillRef.current?.focus?.();
    },
    // NEW: Insert media blocks (images and videos)
    insertMediaBlocks: (media) => {
      return quillRef.current?.insertMediaBlocks?.(media) || false;
    },
    // Legacy: Insert image blocks only
    insertImageBlocks: (images) => {
      return quillRef.current?.insertImageBlocks?.(images) || false;
    },
    // Insert video blocks only
    insertVideoBlocks: (videos) => {
      return quillRef.current?.insertVideoBlocks?.(videos) || false;
    },
    // NEW: Get media block metadata
    getMediaBlockMetadata: (block) => {
      return quillRef.current?.getMediaBlockMetadata?.(block) || null;
    },
    // Legacy: Get image block metadata
    getImageBlockMetadata: (block) => {
      return quillRef.current?.getImageBlockMetadata?.(block) || null;
    },
    // NEW: Open media picker dialog
    openMediaPicker: () => {
      media.handleMediaRequest();
    }
  }));

  const preview = useMediaPreview({
    mediaList,
  });

  const handleTemplateSave = async (options = {}) => {
    if (readOnly) return true;
    const { silent = false } = options;
    const draftVersion = latestDraftRef.current?.updatedAt ?? null;
    setIsSaving(true);
    const contentToSave = templateDraft || templateContent || template?.defaults || {};
    const mediaToSave = (isBabyTemplatePage ? templateMedia : (page.media || []))
      .filter((item) => item?.url)
      .map((item) => ({
        url: item.url,
        storagePath: item.storagePath || item.url,
        name: item.name || 'Image',
        type: item.type || 'image',
        ...(item.albumId ? { albumId: item.albumId } : {}),
      }));
    const normalizedContent = { ...contentToSave };

    if (isBabyTemplatePage) {
      const firstImage = mediaToSave.find((item) => item?.url && (item?.type || 'image') === 'image');
      normalizedContent.imageUrl = firstImage?.url || '';
      const overLimitFields = [];
      if (countPlainTextChars(normalizedContent?.dadNotes || '') > BABY_REFLECTION_MAX_CHARS) {
        overLimitFields.push('Dad reflection');
      }
      if (countPlainTextChars(normalizedContent?.momNotes || '') > BABY_REFLECTION_MAX_CHARS) {
        overLimitFields.push('Mom reflection');
      }
      if (overLimitFields.length > 0) {
        if (!silent) {
          toast({
            title: 'Character limit exceeded',
            description: `${overLimitFields.join(' and ')} must be ${BABY_REFLECTION_MAX_CHARS} characters or fewer before saving.`,
            variant: 'destructive',
          });
        }
        setIsSaving(false);
        return false;
      }
    }

    const templatePageName = (normalizedContent.title || '').trim() || 'Untitled Page';
    const shortNote = templatePageName;
    const note = buildJournalNote(normalizedContent) || textToHtml(shortNote);
    const validationResult = validatePageContentLimits({ note, content: normalizedContent });
    if (!validationResult.isValid) {
      if (!silent) {
        toast({
          title: 'Page limit exceeded',
          description: validationResult.error,
          variant: 'destructive',
        });
      }
      setIsSaving(false);
      return false;
    }

    try {
      if (page.id.startsWith('temp_')) {
        const createPageFn = httpsCallable(functions, 'createPage');
        const result = await createPageFn({
          bookId,
          chapterId,
          note,
          media: mediaToSave,
          embeddedMedia: [],
          pageName: templatePageName,
          order: page.order,
          type: template?.type,
          templateVersion: template?.templateVersion,
          content: normalizedContent,
          theme: template?.theme,
        });
        const newPage = result.data.page;
        onReplacePageId?.(page.id, {
          ...newPage,
          pageName: newPage.pageName ?? templatePageName,
          shortNote,
          media: mediaToSave,
          embeddedMedia: [],
          content: normalizedContent
        }, { savedDraftVersion: draftVersion });
        if (!silent) {
          toast({ title: 'Page Created', description: 'Your draft page has been saved.' });
        }
      } else {
        const updatePageFn = httpsCallable(functions, 'updatePage');
        await updatePageFn({
          bookId,
          chapterId,
          pageId: page.id,
          note,
          media: mediaToSave,
          embeddedMedia: [],
          pageName: templatePageName,
          type: template?.type,
          templateVersion: template?.templateVersion,
          content: normalizedContent,
          theme: template?.theme,
        });
        onPageUpdate({
          ...page,
          note,
          pageName: templatePageName,
          shortNote,
          media: mediaToSave,
          embeddedMedia: [],
          content: normalizedContent,
          type: template?.type,
          templateVersion: template?.templateVersion,
          theme: template?.theme,
        });
        if (!silent) {
          toast({ title: 'Success', description: 'Page saved.' });
        }
      }

      const latestDraft = latestDraftRef.current;
      if (!latestDraft || latestDraft.updatedAt === draftVersion) {
        onDraftChange?.(page.id, null);
      }
      return true;
    } catch (error) {
      console.error('Save error detailed:', error);
      if (!silent) {
        toast({ title: 'Save Failed', description: error.message || 'Unknown save error', variant: 'destructive' });
      }
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const handleSave = async (options = {}) => {
    if (readOnly) return true;
    const { silent = false } = options;
    const draftVersion = latestDraftRef.current?.updatedAt ?? null;
    if (isTemplatePage) {
      return await handleTemplateSave({ silent });
    }
    setIsSaving(true);
    const htmlToSave = await getCurrentHTML();
    const validationResult = validatePageContentLimits({ note: htmlToSave });
    if (!validationResult.isValid) {
      if (!silent) {
        toast({
          title: 'Page limit exceeded',
          description: validationResult.error,
          variant: 'destructive',
        });
      }
      setIsSaving(false);
      return false;
    }
    const plain = stripHtml(htmlToSave);
    const shortNote = plain.substring(0, 40) + (plain.length > 40 ? '...' : '');

    // Preserve `/media` items, which are indexed on the page without a matching
    // BlockNote block, alongside media explicitly embedded in the editor.
    const currentBlocks = quillRef.current?.getBlocks?.() || [];
    const blockEmbeddedMedia = extractEmbeddedMedia(currentBlocks);
    const indexedPageMedia = (Array.isArray(page.embeddedMedia) ? page.embeddedMedia : [])
      .filter((item) => item?.source === 'pageMedia');
    const embeddedMediaToSave = [...blockEmbeddedMedia, ...indexedPageMedia].filter((item, index, items) => {
      const identity = item?.storagePath || item?.url;
      return identity && items.findIndex((candidate) => (candidate?.storagePath || candidate?.url) === identity) === index;
    });

    try {
      if (page.id.startsWith('temp_')) {
        const createPageFn = httpsCallable(functions, 'createPage');
        const result = await createPageFn({
          bookId,
          chapterId,
          note: htmlToSave,
          media: page.media || [],
          embeddedMedia: embeddedMediaToSave,
          ...(page.pageName !== undefined ? { pageName: page.pageName } : {}),
          order: page.order
        });
        const newPage = result.data.page;
        onReplacePageId?.(page.id, newPage, { savedDraftVersion: draftVersion });
        if (!silent) {
          toast({ title: 'Page Created', description: 'Your draft page has been saved.' });
        }
      } else {
        const updatePageFn = httpsCallable(functions, 'updatePage');
        await updatePageFn({
          bookId,
          chapterId,
          pageId: page.id,
          note: htmlToSave,
          media: page.media || [],
          embeddedMedia: embeddedMediaToSave,
          ...(page.pageName !== undefined ? { pageName: page.pageName } : {})
        });
        onPageUpdate({
          ...page,
          note: htmlToSave,
          pageName: page.pageName ?? '',
          shortNote,
          embeddedMedia: embeddedMediaToSave,
        });
        if (!silent) {
          toast({ title: 'Success', description: 'Page saved.' });
        }
      }

      // Reconciliation: Untrack deleted album media (images and videos)
      if (previousBlocksRef.current) {
        const deletedMedia = findDeletedAlbumMedia(previousBlocksRef.current, currentBlocks);
        if (deletedMedia.length > 0) {
          console.log(`Found ${deletedMedia.length} deleted album media item(s) to untrack`);
          await untrackDeletedAlbumMedia(deletedMedia);
        }
      }

      // Update previousBlocksRef for next save comparison
      previousBlocksRef.current = [...currentBlocks];

      const latestDraft = latestDraftRef.current;
      if (!latestDraft || latestDraft.updatedAt === draftVersion) {
        onDraftChange?.(page.id, null);
      }
      return true;
    } catch (error) {
      console.error('Save error detailed:', error);
      if (!silent) {
        toast({ title: 'Save Failed', description: error.message || 'Unknown save error', variant: 'destructive' });
      }
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const updateLimitStatusFromMeasure = () => {
    if (isFlowingWritingPage) return;
    const measureRoot = contentMeasureRef.current;
    const editorContentEl = measureRoot?.querySelector('.bn-editor');
    let contentHeight = 0;

    if (editorContentEl) {
      const range = document.createRange();
      range.selectNodeContents(editorContentEl);
      const rect = range.getBoundingClientRect();
      const computedStyle = window.getComputedStyle(editorContentEl);
      const paddingTop = Number.parseFloat(computedStyle.paddingTop || '0') || 0;
      const paddingBottom = Number.parseFloat(computedStyle.paddingBottom || '0') || 0;
      contentHeight = rect.height + paddingTop + paddingBottom;
    }

    const scrollH = Math.max(0, contentHeight, measureRoot?.scrollTop ?? 0);
    const recommendedH = pageHeightPx || 0;
    if (recommendedH <= 0) return;
    const ratio = scrollH / recommendedH;
    if (ratio > 1.02) setLimitStatus('full');
    else if (ratio > 0.96) setLimitStatus('warning');
    else setLimitStatus('ok');
  };

  const handleBlocksChange = (blocks) => {
    if (readOnly) return;
    const nextDraft = {
      ...(draft || {}),
      blocks,
      updatedAt: Date.now(),
    };
    onDraftChange?.(page.id, nextDraft);
    if (!isFlowingWritingPage) onBlocksChange?.(page.id, blocks);
    onUserInput?.(page.id);
    if (!isFlowingWritingPage) requestAnimationFrame(updateLimitStatusFromMeasure);
  };

  const handlePageNameChange = (pageName) => {
    if (readOnly) return;
    onPageUpdate?.({ ...page, pageName });
    onDraftChange?.(page.id, { ...(draft || {}), pageName, updatedAt: Date.now() });
  };

  // Fast-path: detect typing at end of page when near overflow
  const handleKeyDownCapture = (e) => {
    if (readOnly) return;
    // Track user input timestamp
    onUserInput?.(page.id);
    if (isFlowingWritingPage) return;

    // Track content fill status while typing.
    if (e.key === 'Backspace') return;
    if (e.key.length > 1) return;
    requestAnimationFrame(updateLimitStatusFromMeasure);
  };

  const layoutStyles = {
    a4: 'bg-white shadow-2xl p-[5%] page-sheet group',
    scrapbook: 'bg-white shadow-2xl p-[5%] page-sheet group',
    standard: 'page-sheet page-sheet-standard w-full flex flex-col max-w-[76rem] mx-auto px-6 sm:px-8 pt-7 pb-10 group'
  };

  const PAGE_SIZES_MM = {
    a4: { width: 210, height: 297 },
    scrapbook: { width: 254, height: 254 }
  };

  const mmToPx = (mm) => (mm * 96) / 25.4;

  const pageOuterRef = useRef(null);
  const [pageHeightPx, setPageHeightPx] = useState(null);
  const [pageScale, setPageScale] = useState(1);
  const [pageSizePx, setPageSizePx] = useState({ width: null, height: null });

  useEffect(() => {
    const outerEl = pageOuterRef.current;
    const sizeMm = PAGE_SIZES_MM[layoutMode] || null;

    const compute = () => {
      if (sizeMm) {
        const widthPx = mmToPx(sizeMm.width);
        const heightPx = mmToPx(sizeMm.height);
        const availableWidth = outerEl?.clientWidth || widthPx;
        const scale = Math.min(1, availableWidth / widthPx);

        setPageSizePx({ width: widthPx, height: heightPx });
        setPageScale(scale);
        setPageHeightPx(heightPx);
        requestAnimationFrame(updateLimitStatusFromMeasure);
        return;
      }

      if (typeof standardPageHeightPx === 'number' && standardPageHeightPx > 0) {
        setPageHeightPx(Math.max(420, Math.floor(standardPageHeightPx)));
        requestAnimationFrame(updateLimitStatusFromMeasure);
      }
    };

    compute();
    const ro = new ResizeObserver(() => compute());
    if (outerEl) ro.observe(outerEl);
    return () => ro.disconnect();
  }, [layoutMode, standardPageHeightPx]);

  const fixedLayout = layoutMode === 'a4' || layoutMode === 'scrapbook';

  // Text can run past the end of a sheet. The actions under the sheet then start below that text.
  const [sheetOverflowPx, setSheetOverflowPx] = useState(0);
  useEffect(() => {
    const sheet = pageRootRef.current;
    const text = contentMeasureRef.current;
    if (!fixedLayout || !sheet || !text) return undefined;
    const measure = () => setSheetOverflowPx(Math.max(0, Math.round((text.offsetTop + text.scrollHeight - sheet.offsetHeight) * pageScale)));
    const observer = new ResizeObserver(measure);
    observer.observe(text);
    return () => observer.disconnect();
  }, [fixedLayout, pageScale]);
  const sizeMm = PAGE_SIZES_MM[layoutMode];
  const scaledWidth = pageSizePx.width ? Math.round(pageSizePx.width * pageScale) : null;
  const scaledHeight = pageSizePx.height ? Math.round(pageSizePx.height * pageScale) : null;
  const fallbackHeightPx = 420;
  const recommendedPageHeightPx = pageHeightPx || fallbackHeightPx;
  const standardHeightStyle = pageHeightPx
    ? { minHeight: `${pageHeightPx}px` }
    : { minHeight: `${fallbackHeightPx}px` };
  const clipPrompt = rewrite.aiStyle.trim();
  const isLastPage = pageIndex >= totalPages - 1;
  const showNewPageAction = isLastPage && typeof onAddPage === 'function';
  const showPageOverflowCue = !readOnly && !isTemplatePage && !isFlowingWritingPage && limitStatus === 'full';
  const overflowCueLabel = 'Recommended page length reached';

  const handleNewPageAction = async () => {
    const didSave = await handleSave();
    if (didSave === false) return;
    onAddPage?.(true, '', page.id);
  };

  const handleCreateVideoAction = async () => {
    await onCreateVideo?.({
      pageId: page.id,
      instruction: isFlowingWritingPage ? '' : clipPrompt,
    });
  };

  const surfaceStyle = isFlowingWritingPage || isFlowingJournalPage ? 'page-sheet page-sheet-writing group' : (layoutStyles[layoutMode] || layoutStyles.standard);

  const showPageActions = fixedLayout && !readOnly && !isBabyTemplatePage;
  const pageLinks = totalPages > 1 && typeof onNavigate === 'function' && (
    <PageLinks pageIndex={pageIndex} totalPages={totalPages} previousName={previousPageName} nextName={nextPageName} onNavigate={onNavigate} />
  );
  const journalSaveBar = isBabyTemplatePage && !readOnly && (
    <JournalSaveBar
      pageIndex={pageIndex}
      totalPages={totalPages}
      limits={babyReflectionLimits}
      unsaved={!!draft || page.id.startsWith('temp_')}
      isSaving={isSaving}
      onSave={handleSave}
    />
  );

  return (
    <div
      ref={pageOuterRef}
      className={fixedLayout ? 'w-full flex flex-col items-start' : undefined}
    >
      {fixedLayout && journalSaveBar && <div className="w-full">{journalSaveBar}</div>}
      <div
        className={fixedLayout ? 'page-sheet-outer' : undefined}
        style={fixedLayout && scaledWidth && scaledHeight ? { width: `${scaledWidth}px`, height: `${scaledHeight}px` } : undefined}
      >
        <div
          ref={pageRootRef}
          className={`page-editor-surface ${surfaceStyle} overflow-visible relative`}
          style={fixedLayout && sizeMm ? {
            width: `${sizeMm.width}mm`,
            height: `${sizeMm.height}mm`,
            transform: `scale(${pageScale})`,
            transformOrigin: 'top left'
          } : standardHeightStyle}
          onMouseDownCapture={() => onFocus?.(page.id)}
          onTouchStartCapture={() => onFocus?.(page.id)}
        >
          <div ref={contentMeasureRef} className={isTemplatePage && !isFlowingJournalPage ? 'min-h-full overflow-visible flex flex-col' : isFlowingJournalPage ? 'min-h-full overflow-visible flex flex-col page-writing-scroll journal-scroll' : 'min-h-full overflow-visible flex flex-col page-writing-scroll'}>
            {isFlowingWritingPage ? (
              <WritingPageHeader
                page={page}
                chapterId={chapterId}
                chapterTitle={chapterTitle}
                pageIndex={pageIndex}
                totalPages={totalPages}
                stats={writingStats}
                hasDraft={!!draft}
                readOnly={readOnly}
                isSaving={isSaving}
                onSave={handleSave}
                onNewPage={typeof onAddPage === 'function' ? handleNewPageAction : undefined}
                onDelete={() => onRequestPageDelete?.(page, pageIndex)}
                canCreateVideo={canCreateVideo}
                creatingVideoJob={creatingVideoJob}
                onCreateVideo={handleCreateVideoAction}
                clipPreviewUrl={clipPreviewUrl}
                clipStatus={clipStatus}
                clipJobStatus={clipJobStatus}
                aiBusy={rewrite.aiBusy}
                aiStyle={rewrite.aiStyle}
                onAiStyleChange={rewrite.setAiStyle}
                onRewrite={rewrite.callRewrite}
                lengthGuideTarget={lengthGuideTarget}
                onLengthGuideTargetChange={onLengthGuideTargetChange}
                onPageNameChange={handlePageNameChange}
              />
            ) : isFlowingJournalPage ? journalSaveBar : (
              <div className="flex justify-center items-center mb-6 relative">
                  {chapterTitle && (
                <div className="page-editor-chapter-title text-xs font-semibold text-muted-foreground mb-1">
                  {chapterTitle}
                </div>
              )}
              </div>
            )}

            {pageFiles.attachedPageFiles.length > 0 && (
              <AttachedFiles files={pageFiles.attachedPageFiles} removingId={pageFiles.removingPageFileId} onRemove={pageFiles.removePageFile} />
            )}

            {/* Hidden file input for uploader */}
            <input
              ref={media.fileInputRef}
              type="file"
              accept="image/*,video/*"
              multiple
              className="hidden"
              onChange={media.handleFileSelect}
            />

            {/* Media Picker Dialog */}
            <MediaPickerDialog
              open={media.mediaPickerOpen}
              onOpenChange={media.handleMediaPickerOpenChange}
              inline={media.mediaPickerContext === MEDIA_PICKER_CONTEXT_INLINE}
              tab={media.mediaPickerTab}
              onSelectUpload={() => { if (media.ensureMediaUploadAllowed()) media.setMediaPickerTab('upload'); }}
              onSelectLibrary={() => media.setMediaPickerTab('library')}
              canUploadMedia={canUploadMedia}
              accountId={pageFiles.uploadAccountId}
              attachDisabled={readOnly || !canUploadMedia || !page?.id || page.id.startsWith('temp_')}
              onAttachFiles={pageFiles.attachPageFiles}
              onChooseFiles={media.openFileDialog}
              albums={media.albums}
              selectedAlbumId={media.selectedAlbumId}
              onSelectAlbum={media.setSelectedAlbumId}
              albumMedia={media.albumMedia}
              loadingAlbums={media.loadingAlbums}
              selectedAssets={media.selectedAssets}
              onToggleAsset={media.toggleAssetSelection}
              onClearSelection={() => media.setSelectedAssets([])}
              onAddSelected={media.handleSaveSelectedAssets}
            />

            {/* AI Rewrite Preview Dialog */}
            <RewriteSuggestionDialog
              open={rewrite.aiPreviewOpen}
              onOpenChange={rewrite.setAiPreviewOpen}
              title="AI Rewrite Suggestion"
              description="Here is the suggested rewrite. You can apply it or discard it."
              text={rewrite.aiPreviewText}
              bookFont={isFlowingWritingPage}
              actions={[
                { label: 'Discard', variant: 'outline', onClick: () => rewrite.setAiPreviewOpen(false) },
                { label: 'Insert at Cursor', variant: 'secondary', onClick: () => rewrite.applyRewrite('insert') },
                { label: 'Replace All', variant: 'appPrimary', onClick: () => rewrite.applyRewrite('replace') },
              ]}
            />

            {/* Reflection Rewrite Preview Dialog */}
            <RewriteSuggestionDialog
              open={reflections.blockRewritePreviewOpen}
              onOpenChange={(open) => (open ? reflections.setBlockRewritePreviewOpen(true) : reflections.closeBlockRewritePreview())}
              title="Reflection Rewrite Suggestion"
              description="Apply this rewrite only to the selected reflection block."
              text={reflections.blockRewritePreviewText}
              disabled={!!reflections.saveBusyField}
              actions={[
                { id: 'discard', label: 'Discard', variant: 'outline', onClick: () => reflections.applyBlockRewrite('discard') },
                { id: 'insert', label: 'Insert', variant: 'secondary', onClick: () => reflections.applyBlockRewrite('insert') },
                { id: 'replace', label: 'Replace', variant: 'appPrimary', onClick: () => reflections.applyBlockRewrite('replace') },
              ].filter(({ id }) => reflections.blockRewriteActions.includes(id))}
            />

            <UploadProgress uploads={media.uploadProgress} />

            {/* Legacy Media Grid - Shows media from page.media[] (old format) */}
            {mediaList.length > 0 && !(isTemplatePage && isBabyTemplatePage) && (
              <AttachedMedia items={mediaList} readOnly={readOnly} onOpen={preview.openPreview} onDelete={media.handleMediaDelete} />
            )}

            {/* Notes + controls */}
            <div className={isFlowingJournalPage ? 'journal-column' : `space-y-4 flex-grow flex flex-col ${isTemplatePage ? '' : 'min-h-full'}`}>
              <div className={`flex-grow flex flex-col ${isTemplatePage ? '' : 'min-h-full'}`}>
                <div className="flex items-center justify-between mb-1"></div>

                <div className={isTemplatePage ? '' : 'flex-grow min-h-full'}>
                  <div
                    ref={editorContainerRef}
                    className={isTemplatePage ? 'bg-transparent relative' : `min-h-full bg-transparent relative page-writing-canvas ${isFlowingWritingPage ? 'page-writing-canvas-flow' : !readOnly ? `page-writing-canvas-${limitStatus}` : ''}`}
                    onKeyDownCapture={handleKeyDownCapture}
                    onMouseDownCapture={() => {
                      logContentMeasure('editor mousedown');
                      requestAnimationFrame(() => logContentMeasure('editor mousedown raf'));
                    }}
                  >
                    {isTemplatePage ? (
                      <div className="flex flex-col relative">
                        <TemplatePage
                          template={template}
                          content={templateContent}
                          mediaItems={templateMedia}
                          onChange={handleTemplateChange}
                          onRewriteField={reflections.rewriteReflectionField}
                          onSaveField={reflections.saveReflectionField}
                          rewritePrompts={reflections.reflectionRewritePrompts}
                          onRewritePromptChange={reflections.handleReflectionRewritePromptChange}
                          rewriteBusyField={reflections.rewriteBusyField}
                          saveBusyField={reflections.saveBusyField}
                          pageSaving={isSaving}
                          onImageUpload={media.handleTemplateImageUpload}
                          onAddImages={media.handleTemplateAddImages}
                          onRemoveImage={media.handleTemplateRemoveImage}
                          onOpenMediaPicker={() => media.openMediaPicker(MEDIA_PICKER_CONTEXT_TEMPLATE)}
                          onOpenPreview={preview.openPreview}
                          readOnly={readOnly}
                          canUploadMedia={canUploadMedia}
                          onStartEditing={onStartEditing}
                        />
                      </div>
                    ) : (
                      <>
                        {!readOnly && (
                          <GenerateImagePrompt
                            open={imagePrompt.genImgOpen}
                            prompt={imagePrompt.genImgPrompt}
                            onPromptChange={imagePrompt.setGenImgPrompt}
                            onCancel={imagePrompt.closeGenImagePrompt}
                            onSubmit={imagePrompt.submitGenImagePrompt}
                            inputRef={imagePrompt.genImgInputRef}
                            useContext={imagePrompt.genImgUseContext}
                            onUseContextChange={imagePrompt.setGenImgUseContext}
                            isSubmitting={imagePrompt.genImgLoading}
                          />
                        )}
                        <BlockEditor
                          key={page.id}
                          ref={quillRef}
                          initialBlocks={draft?.blocks}
                          savedContent={page.note || ""}
                          hasUnsavedChanges={draft != null}
                          onBlocksChange={handleBlocksChange}
                          onSave={handleSave}
                          onFocus={() => {
                            logContentMeasure('editor focus');
                            requestAnimationFrame(() => logContentMeasure('editor focus raf'));
                            onFocus?.(page.id);
                          }}
                          onMediaRequest={media.handleMediaRequest}
                          onGenImageRequest={imagePrompt.openGenImagePrompt}
                          readOnly={readOnly}
                        />
                        {showPageOverflowCue && (
                          <div
                            className={`page-overflow-cue page-overflow-cue-${limitStatus}`}
                            aria-hidden="true"
                            style={{ top: `${Math.max(120, recommendedPageHeightPx - 84)}px` }}
                          >
                            <div className="page-overflow-cue-pill">{overflowCueLabel}</div>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Focus Trigger */}
              <div
                className="absolute inset-0 -z-10"
                onClick={() => onFocus && onFocus(page.id)}
              />
            </div>

            {/* Media Preview Overlay */}
            {preview.previewOpen && preview.previewItem && (
              <MediaPreview
                item={preview.previewItem}
                index={preview.previewIndex}
                total={mediaList.length}
                onClose={preview.closePreview}
                onPrevious={preview.goPrev}
                onNext={preview.goNext}
              />
            )}

            {/* Delete Confirmation Modal */}
            {!readOnly && (
              <ConfirmationModal
                isOpen={!!media.mediaToDelete}
                onClose={() => media.setMediaToDelete(null)}
                onConfirm={media.confirmMediaDelete}
                title="Delete Media"
                description="Are you sure you want to remove this media from the page? This cannot be undone."
              />
            )}

            {isFlowingWritingPage ? pageLinks : isBabyTemplatePage && (
              <div className="journal-column journal-column-end">
                {!readOnly && (
                  <JournalActionBar
                    limits={babyReflectionLimits}
                    isSaving={isSaving}
                    canCreateVideo={canCreateVideo}
                    creatingVideoJob={creatingVideoJob}
                    onCreateVideo={handleCreateVideoAction}
                    onNewPage={showNewPageAction ? handleNewPageAction : undefined}
                  />
                )}
                {pageLinks}
              </div>
            )}
            {/* Keeps the room the actions below used to take here, so text still moves to the next page at the same point. */}
            {showPageActions && <div aria-hidden="true" className="h-[90px] shrink-0" />}
          </div>
        </div>
      </div>
      {/* Page actions sit under the sheet, not in it, so they keep their size when a phone shrinks the sheet. */}
      {showPageActions && (
        <div
          className="max-w-full"
          style={{ width: scaledWidth ? `${scaledWidth}px` : undefined, marginTop: sheetOverflowPx || undefined }}
          onMouseDownCapture={() => onFocus?.(page.id)}
          onTouchStartCapture={() => onFocus?.(page.id)}
        >
          <PageActionBar
            aiStyle={rewrite.aiStyle}
            onAiStyleChange={rewrite.setAiStyle}
            aiBusy={rewrite.aiBusy}
            onRewrite={rewrite.callRewrite}
            isSaving={isSaving}
            canCreateVideo={canCreateVideo}
            creatingVideoJob={creatingVideoJob}
            onCreateVideo={handleCreateVideoAction}
            onSave={handleSave}
            onNewPage={showNewPageAction ? handleNewPageAction : undefined}
            onDelete={() => onRequestPageDelete?.(page, pageIndex)}
          />
        </div>
      )}
    </div>
  );
});

export default PageEditor;
