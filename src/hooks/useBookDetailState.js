import { useRef, useState } from 'react';

export const useBookDetailState = () => {
  const [pageDrafts, setPageDrafts] = useState({});
  const [pageSaveConfirmOpen, setPageSaveConfirmOpen] = useState(false);
  const [pendingPageAction, setPendingPageAction] = useState(null);
  const [publishModalOpen, setPublishModalOpen] = useState(false);
  const [editBookModalOpen, setEditBookModalOpen] = useState(false);

  const pageRefs = useRef({});
  const pageContainerRefs = useRef({});
  const scrollContainerRef = useRef(null);
  const [activePageId, setActivePageId] = useState(null);
  const [isSavingChapter, setIsSavingChapter] = useState(false);
  const [isChatMinimized, setIsChatMinimized] = useState(false);
  const [standardPageHeightPx, setStandardPageHeightPx] = useState(0);
  const [scrollContainerWidthPx, setScrollContainerWidthPx] = useState(0);

  return {
    pageDrafts,
    setPageDrafts,
    pageSaveConfirmOpen,
    setPageSaveConfirmOpen,
    pendingPageAction,
    setPendingPageAction,
    publishModalOpen,
    setPublishModalOpen,
    editBookModalOpen,
    setEditBookModalOpen,
    pageRefs,
    pageContainerRefs,
    scrollContainerRef,
    activePageId,
    setActivePageId,
    isSavingChapter,
    setIsSavingChapter,
    isChatMinimized,
    setIsChatMinimized,
    standardPageHeightPx,
    setStandardPageHeightPx,
    scrollContainerWidthPx,
    setScrollContainerWidthPx
  };
};
