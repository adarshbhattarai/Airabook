export const knowledgeCollections = [
  { id: 'sample-hr', name: 'HR & company policies', description: 'Employee handbook, workplace policies, and onboarding resources for the team.', createdAt: '2026-11-14T09:00:00Z' },
  { id: 'sample-product', name: 'Product documentation', description: 'Product guides, feature references, and technical documentation in one place.', createdAt: '2026-11-13T09:00:00Z' },
  { id: 'sample-support', name: 'Customer support', description: 'Common questions, troubleshooting guides, and helpful answers for customers.', createdAt: '2026-11-12T09:00:00Z' },
];

export function knowledgePreviewPdf() {
  let pdf = '%PDF-1.4\n';
  const offsets = [];
  const stream = 'BT /F1 14 Tf 40 100 Td (Document preview) Tj ET';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 240 180] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  for (const [index, object] of objects.entries()) {
    offsets.push(Buffer.byteLength(pdf));
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  }
  const xref = Buffer.byteLength(pdf);
  const entries = offsets.map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('');
  return Buffer.from(`${pdf}xref\n0 6\n0000000000 65535 f \n${entries}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
}

const pdf = knowledgePreviewPdf();
const wordMime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const documentType = (name) => name.endsWith('.pdf') ? 'PDF' : name.endsWith('.docx') ? 'DOCX' : 'MARKDOWN';

const fixtures = [
  ['handbook', 'Employee handbook.pdf', 'sample-hr', 'READY', pdf],
  ['start', 'Getting started.docx', 'sample-product', 'READY', 'Before you begin\nChoose your enterprise workspace.'],
  ['policy', 'Leave policy.pdf', 'sample-hr', 'PROCESSING', pdf],
  ['troubleshoot', 'Troubleshooting guide.pdf', 'sample-support', 'READY', pdf],
  ['api', 'API reference.md', 'sample-product', 'READY', 'Requests require an authenticated account.\n\n## Example response'],
  ['conduct', 'Code of conduct.pdf', 'sample-hr', 'FAILED', null],
  ['faq', 'Customer FAQ.docx', 'sample-support', 'READY', 'How do I organize documents?\nGroup related documents into collections.'],
  ['release', 'Release notes.md', 'sample-product', 'PROCESSING', '# Release notes'],
  ['unfiled', 'Unfiled account document.md', null, 'NOT_STARTED', '# Outside Knowledge Base'],
];

function fileRecord({ id, accountId, groupId, name, sizeBytes, mimeType, status = 'NOT_STARTED' }) {
  return {
    id, accountId, groupId, name, sizeBytes, mimeType, documentType: documentType(name), status: 'READY',
    scope: 'library', canDelete: true, references: [], createdAt: '2026-11-14T12:00:00Z',
    vectorization: { enabled: status !== 'NOT_STARTED', status },
  };
}

export function knowledgeFilesFixture({ seed = true } = {}) {
  const accounts = new Map();
  return {
    uploads: [], reads: [], deletes: [], deleteResponse: null, deleteGate: null,
    indexRequests: [], indexGate: null, indexResponse: null,
    failOnce: new Set(), previewFailures: new Set(), listStatus: 0, pageSize: null,
    files(accountId) {
      if (!accounts.has(accountId)) {
        accounts.set(accountId, seed ? fixtures.map(([id, name, groupId, status, content]) => {
          const mimeType = name.endsWith('.pdf') ? 'application/pdf' : name.endsWith('.docx') ? wordMime : 'text/markdown';
          return { record: fileRecord({ id, name, accountId, groupId, status, mimeType, sizeBytes: 4096 }), content };
        }) : []);
      }
      return accounts.get(accountId);
    },
    async route(route) {
      const request = route.request();
      const url = new URL(request.url());
      const [, accountId, resource, fileId, actionPath] = url.pathname.match(/^\/api\/v1\/accounts\/([^/]+)\/(upload|files)(?:\/([^/]+)(\/content|\/vectorize(?:\/retry)?)?)?$/) || [];
      const reply = (data, status = 200) => route.fulfill({ status, json: data });
      if (!resource) return route.fallback();
      const files = this.files(accountId);
      const auth = request.headers().authorization;
      if (resource === 'upload' && request.method() === 'POST') {
        const contentType = request.headers()['content-type'];
        const form = await new Request(url, { method: 'POST', headers: { 'content-type': contentType }, body: request.postDataBuffer() }).formData();
        const file = form.get('file');
        const groupId = form.get('groupId');
        const scope = form.get('scope');
        const bytes = Buffer.from(await file.arrayBuffer());
        this.uploads.push({ accountId, groupId, scope, auth, name: file.name, bytes });
        if (this.failOnce.delete(file.name)) return reply({ message: 'File storage is temporarily unavailable.' }, 503);
        const record = fileRecord({ id: `upload-${this.uploads.length}`, groupId, accountId, name: file.name, mimeType: file.type, sizeBytes: file.size });
        const content = record.documentType === 'DOCX' ? 'Text extracted from the uploaded Word document.' : bytes;
        files.unshift({ record, content });
        return reply(record, 201);
      }
      if (fileId) {
        const index = files.findIndex(({ record }) => record.id === fileId);
        const file = files[index];
        if (request.method() === 'POST' && actionPath?.startsWith('/vectorize')) {
          this.indexRequests.push({ accountId, fileId, auth, action: actionPath, body: request.postDataJSON() });
          await this.indexGate;
          if (!file) return reply({ message: 'File was not found.' }, 404);
          if (file.record.documentType === 'DOCX') return reply({ message: 'Only PDF and Markdown can be vectorized.' }, 415);
          if (this.indexResponse) return reply(this.indexResponse.body, this.indexResponse.status);
          file.record.vectorization = { enabled: true, status: 'QUEUED' };
          return reply({ fileId, status: 'QUEUED', jobId: `index-${fileId}` }, 202);
        }
        if (request.method() === 'DELETE' && !actionPath) {
          this.deletes.push({ accountId, fileId, auth });
          await this.deleteGate;
          if (!file) return reply({ message: 'File was not found.' }, 404);
          if (!file.record.canDelete) return reply({ message: 'You cannot delete this file.' }, 403);
          if (this.deleteResponse) {
            const { status, message, cleanupPending } = this.deleteResponse;
            if (cleanupPending) files.splice(index, 1);
            return reply({ error: 'Service Unavailable', message }, status);
          }
          files.splice(index, 1);
          return route.fulfill({ status: 204 });
        }
        this.reads.push({ accountId, fileId, auth, action: actionPath, query: url.searchParams });
        if (!actionPath) return file ? reply(file.record) : reply({ message: 'File was not found.' }, 404);
        if (this.previewFailures.delete(fileId)) return reply({ message: 'File preview is temporarily unavailable.' }, 503);
        if (!file?.content) return reply({ message: 'No readable text was found for this document.' }, 404);
        const contentType = file.record.documentType === 'DOCX' ? 'text/plain' : file.record.mimeType;
        return route.fulfill({ contentType, body: file.content });
      }
      this.reads.push({ accountId, fileId, auth, query: url.searchParams });
      if (this.listStatus) return reply({ message: 'File list unavailable.' }, this.listStatus);
      const page = Number(url.searchParams.get('page'));
      const size = this.pageSize || Number(url.searchParams.get('size'));
      const totalPages = Math.ceil(files.length / size);
      return reply({ items: files.slice(page * size, (page + 1) * size).map(({ record }) => record),
        page, size, totalItems: files.length, totalPages, hasNext: page + 1 < totalPages, hasPrevious: page > 0 });
    },
  };
}
