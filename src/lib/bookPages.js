// Ordering and merging the pages of a chapter in the book editor.

export const compareOrder = (a, b) => {
  const left = a == null ? '' : String(a);
  const right = b == null ? '' : String(b);
  return left.localeCompare(right, undefined, { numeric: true, sensitivity: 'base' });
};

export const upsertPageById = (pageCollection = [], pageToUpsert) => {
  if (!pageToUpsert?.id) return [...pageCollection].sort((a, b) => compareOrder(a.order, b.order));
  const existingIndex = pageCollection.findIndex((pageItem) => pageItem.id === pageToUpsert.id);
  const nextPages = existingIndex >= 0
    ? pageCollection.map((pageItem) => (pageItem.id === pageToUpsert.id ? { ...pageItem, ...pageToUpsert } : pageItem))
    : [...pageCollection, pageToUpsert];
  return nextPages.sort((a, b) => compareOrder(a.order, b.order));
};

export const upsertPageSummaryById = (pageSummaryCollection = [], pageSummaryToUpsert) => {
  if (!pageSummaryToUpsert?.pageId) return [...pageSummaryCollection].sort((a, b) => compareOrder(a.order, b.order));
  const existingIndex = pageSummaryCollection.findIndex((summaryItem) => summaryItem.pageId === pageSummaryToUpsert.pageId);
  const nextSummary = existingIndex >= 0
    ? pageSummaryCollection.map((summaryItem) => (
      summaryItem.pageId === pageSummaryToUpsert.pageId
        ? { ...summaryItem, ...pageSummaryToUpsert }
        : summaryItem
    ))
    : [...pageSummaryCollection, pageSummaryToUpsert];
  return nextSummary.sort((a, b) => compareOrder(a.order, b.order));
};

export function mergePersistedAndTempPagesNow(persistedPages = [], existingPages = [], chapterId) {
  const persistedOrders = new Set(
    (persistedPages || [])
      .map((page) => (page?.order == null ? '' : String(page.order)))
      .filter((order) => order.length > 0)
  );

  const tempPages = (existingPages || []).filter((page) => {
    if (!page?.id?.startsWith('temp_') || page.chapterId !== chapterId) return false;
    const orderKey = page?.order == null ? '' : String(page.order);
    return !orderKey || !persistedOrders.has(orderKey);
  });

  const combined = [...persistedPages, ...tempPages];
  const dedupedById = combined.filter((page, index, list) => (
    list.findIndex((candidate) => candidate?.id === page?.id) === index
  ));

  return dedupedById.sort((a, b) => {
    const left = a?.order == null ? '' : String(a.order);
    const right = b?.order == null ? '' : String(b.order);
    return left.localeCompare(right, undefined, { numeric: true, sensitivity: 'base' });
  });
}

export const isBlocksEmpty = (blocks = []) => {
  if (!Array.isArray(blocks) || blocks.length === 0) return true;
  return blocks.every((block) => {
    if (!block) return true;
    if (block.type === 'image' || block.type === 'video') return false;
    if (Array.isArray(block.content)) {
      const text = block.content.map(part => part?.text || '').join('').trim();
      return text.length === 0;
    }
    if (typeof block.text === 'string') return block.text.trim().length === 0;
    return true;
  });
};

// --- focusWithRetry: helper for reliable cursor placement on newly created pages ---
export const focusWithRetry = async (pageRefs, pageId, position = 'start', maxAttempts = 20) => {
  console.log(`🎯 focusWithRetry called: pageId=${pageId}, position=${position}`);
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const api = pageRefs.current?.[pageId];
    if (api) {
      const focusFn = position === 'end' ? api.focusAtEnd : api.focusAtStart;
      console.log(`  Attempt ${attempt + 1}: api found, calling focusFn (${position})...`);
      if (focusFn?.()) {
        console.log(`  ✅ Focus successful on page ${pageId} at ${position}`);
        return true;
      }
    } else {
      console.log(`  Attempt ${attempt + 1}: api not ready yet...`);
    }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  console.log(`  ❌ Focus failed after ${maxAttempts} attempts for page ${pageId}`);
  return false;
};
