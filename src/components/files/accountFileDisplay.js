export const formatDate = (value) => {
  if (!value) return 'Recently uploaded';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Recently uploaded' : new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(date);
};

export const getFileLocation = (file) => {
  const locations = new Set();
  const referenceTypes = (file.references || []).map((reference) => String(reference.type || reference.referenceType || reference.scope || '').toLowerCase());
  if (file.scope === 'conversation' || file.conversationId || referenceTypes.includes('conversation')) locations.add('Conversation');
  if (file.scope === 'page' || file.scope === 'book' || file.bookId || file.pageId || referenceTypes.some((type) => type === 'page' || type === 'book')) locations.add('Book/page');
  if (locations.size === 0) locations.add('My files');
  return [...locations].join(' · ');
};

export const vectorStatus = (file) => String(file.vectorization?.status || 'NOT_STARTED').toUpperCase();
export const vectorEnabled = (file) => file.vectorization?.enabled === true || !['NOT_STARTED', 'OFF'].includes(vectorStatus(file));
const ACTIVE_VECTOR_STATUSES = ['QUEUED', 'PENDING', 'EXTRACTING', 'INDEXING', 'PROCESSING'];
export const getProcessingStatus = (file) => {
  const status = vectorStatus(file);
  if (status === 'READY' || status === 'COMPLETED') return 'Ready for AI search';
  if (ACTIVE_VECTOR_STATUSES.includes(status)) return 'Preparing for AI search';
  if (status === 'FAILED') return 'AI reading failed · retry available';
  return 'Stored · not processed';
};

/** One word for the Status column; `getProcessingStatus` is the full sentence for its tooltip. */
export const getProcessingLabel = (file) => {
  const status = vectorStatus(file);
  if (status === 'READY' || status === 'COMPLETED') return 'Ready';
  if (ACTIVE_VECTOR_STATUSES.includes(status)) return 'Processing';
  return status === 'FAILED' ? 'Failed' : 'Not read';
};

/** The dot color beside the processing text. */
export const getProcessingTone = (file) => {
  const status = vectorStatus(file);
  if (status === 'READY' || status === 'COMPLETED') return 'success';
  if (ACTIVE_VECTOR_STATUSES.includes(status)) return 'warning';
  return status === 'FAILED' ? 'danger' : 'neutral';
};
