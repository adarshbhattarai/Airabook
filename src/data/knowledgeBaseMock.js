// Preview fixtures only. Knowledge Base has no storage or API integration yet.
export const knowledgeBaseMockCollections = [
  {
    id: 'sample-hr',
    name: 'HR & company policies',
    description: 'Employee handbook, workplace policies, and onboarding resources for the team.',
    documentCount: 3,
    createdAt: '2026-11-14T09:00:00Z',
    isSample: true,
  },
  {
    id: 'sample-product',
    name: 'Product documentation',
    description: 'Product guides, feature references, and technical documentation in one place.',
    documentCount: 3,
    createdAt: '2026-11-13T09:00:00Z',
    isSample: true,
  },
  {
    id: 'sample-support',
    name: 'Customer support',
    description: 'Common questions, troubleshooting guides, and helpful answers for customers.',
    documentCount: 2,
    createdAt: '2026-11-12T09:00:00Z',
    isSample: true,
  },
];

const sampleFiles = [
  { id: 'file-handbook', name: 'Employee handbook.pdf', type: 'PDF', collectionId: 'sample-hr', uploadedBy: 'Emily Carter', uploadedAt: '2026-11-14', status: 'ready' },
  { id: 'file-start', name: 'Getting started.docx', type: 'DOCX', collectionId: 'sample-product', uploadedBy: 'James Miller', uploadedAt: '2026-11-14', status: 'ready' },
  { id: 'file-policy', name: 'Leave policy.pdf', type: 'PDF', collectionId: 'sample-hr', uploadedBy: 'Emily Carter', uploadedAt: '2026-11-13', status: 'processing' },
  { id: 'file-troubleshoot', name: 'Troubleshooting guide.pdf', type: 'PDF', collectionId: 'sample-support', uploadedBy: 'Sophia Lee', uploadedAt: '2026-11-13', status: 'ready' },
  { id: 'file-api', name: 'API reference.md', type: 'MD', collectionId: 'sample-product', uploadedBy: 'James Miller', uploadedAt: '2026-11-12', status: 'ready' },
  { id: 'file-conduct', name: 'Code of conduct.pdf', type: 'PDF', collectionId: 'sample-hr', uploadedBy: 'Emily Carter', uploadedAt: '2026-11-12', status: 'attention' },
  { id: 'file-faq', name: 'Customer FAQ.docx', type: 'DOCX', collectionId: 'sample-support', uploadedBy: 'Sophia Lee', uploadedAt: '2026-11-11', status: 'ready' },
  { id: 'file-release', name: 'Release notes.md', type: 'MD', collectionId: 'sample-product', uploadedBy: 'James Miller', uploadedAt: '2026-11-11', status: 'processing' },
];


const samplePreviews = {
  'file-handbook': '# Employee handbook\n\nWelcome to the team. This sample handbook introduces our workplace practices.\n\n## Working together\n\n- Treat colleagues with respect.\n- Keep company information confidential.\n- Contact HR for policy questions.\n\n## Getting started\n\nComplete onboarding and review the policies in this collection.',
  'file-start': '# Getting started\n\nThis sample guide introduces the product workspace.\n\n1. Choose your enterprise workspace.\n2. Create a knowledge collection.\n3. Add documents for your team.\n\n## Before you begin\n\nAsk your workspace administrator about access and permissions.',
  'file-policy': '# Leave policy\n\nThis is an illustrative policy excerpt.\n\n## Requesting time off\n\nSubmit your request to your manager and coordinate coverage with the team. Consult your organization’s approved policy for actual entitlements.',
  'file-troubleshoot': '# Troubleshooting guide\n\n## Unable to sign in\n\nCheck your email address and try the password reset flow.\n\n## Missing workspace access\n\nAsk an administrator to check your membership and invitation status.',
  'file-api': '# API reference\n\n## Authentication\n\nRequests require an authenticated account. This is sample documentation.\n\n## Example response\n\n```json\n{ "collection": "Product documentation", "status": "example" }\n```',
  'file-faq': '# Customer FAQ\n\n## How do I organize documents?\n\nGroup related documents into collections.\n\n## Can I search uploaded documents immediately?\n\nA real document must finish processing before it can be used for AI search. Files added locally are not processed for AI search.',
  'file-release': '# Release notes\n\n## Knowledge Base preview\n\n- Collection library and document list.\n- Local file selection with a 5 MiB file limit.\n- Document details and sample previews.',
};

export const knowledgeBaseMockFiles = sampleFiles.map((file, index) => ({
  ...file,
  sizeBytes: [124928, 28672, 56320, 92160, 4096, 204800, 18432, 2048][index],
  previewText: samplePreviews[file.id],
  previewError: file.status === 'attention' ? 'Sample extraction failure: no readable text was found. A real processing error would be supplied by the backend.' : undefined,
}));
