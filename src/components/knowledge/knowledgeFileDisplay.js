export const knowledgeFileTypes = { PDF: 'PDF document', DOCX: 'Word document', MARKDOWN: 'Markdown' };

export const knowledgeFileStatuses = {
  uploaded: { label: 'Uploaded', tone: 'info', description: 'This document is stored in the collection.' },
  ready: { label: 'Ready', tone: 'success', description: 'This document is ready for AI search.' },
  processing: { label: 'Processing', tone: 'warning', description: 'This document is being prepared for AI search.' },
  attention: { label: 'Needs attention', tone: 'danger', description: 'Preparing this document for AI search failed.' },
};

export const canIndexKnowledgeFile = (file) => ['PDF', 'MARKDOWN', 'DOCX'].includes(file.documentType);

export function getKnowledgeFileStatus(file) {
  const status = file.vectorization?.status;
  if (['READY', 'COMPLETED'].includes(status)) return 'ready';
  if (['QUEUED', 'PENDING', 'EXTRACTING', 'INDEXING', 'PROCESSING'].includes(status)) return 'processing';
  if (status === 'FAILED') return 'attention';
  return 'uploaded';
}

const dateFormat = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

export function formatKnowledgeFileDate(value) {
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? dateFormat.format(timestamp) : '—';
}
