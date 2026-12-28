/** The address of a book in the editor, at a chapter or a page when given. */
export const bookPath = (bookId, chapterId, pageId) => {
  const params = new URLSearchParams();
  if (chapterId) params.set('chapter', chapterId);
  if (chapterId && pageId) params.set('page', pageId);
  const search = params.toString();
  return `/book/${bookId}${search ? `?${search}` : ''}`;
};
