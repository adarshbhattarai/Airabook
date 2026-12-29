import { getBackendApiUrl, getSpringApiUrl } from '@/config/runtimeConfig';

const normalizeBaseUrl = (baseUrl) => {
  if (!baseUrl) return '';
  return baseUrl.endsWith('/') ? baseUrl.slice(0, -1) : baseUrl;
};

const normalizePath = (path) => {
  if (!path) return '';
  return path.startsWith('/') ? path.slice(1) : path;
};

const backendBaseUrl = normalizeBaseUrl(getBackendApiUrl());
const springBaseUrl = normalizeBaseUrl(getSpringApiUrl());

export const SERVICE_ENDPOINTS = {
  spring: {
    baseUrl: springBaseUrl,
    paths: {
      adminUsers: import.meta.env.VITE_SPRING_ADMIN_USERS_ENDPOINT || 'api/v1/users',
      adminUsage: 'api/v1/admin/usage',
      // Can be overridden via VITE_SPRING_BOOK_CREATION_PLAN_ENDPOINT
      bookCreationPlanApply: import.meta.env.VITE_SPRING_BOOK_CREATION_PLAN_ENDPOINT || 'api/v1/chat/planner-agent',
      // Planner streaming endpoint (Flux/SSE)
      bookCreationPlanStream:
        import.meta.env.VITE_SPRING_BOOK_CREATION_PLAN_STREAM_ENDPOINT || '',
      // Optional dedicated endpoint for human-in-the-loop responses
      bookCreationPlanHitlResponse:
        import.meta.env.VITE_SPRING_BOOK_CREATION_PLAN_HITL_ENDPOINT || 'api/v1/chat/planner-agent/stream/decision',
      // HITL decision endpoint for chat/planner card acknowledgements
      chatPlannerHitlDecision:
        import.meta.env.VITE_SPRING_CHAT_HITL_DECISION_ENDPOINT || 'api/v1/chat/planner-agent/stream/decision',
      // Conversation history endpoint for dashboard history picker
      conversationHistory:
        import.meta.env.VITE_SPRING_CONVERSATION_HISTORY_ENDPOINT || 'api/v1/conversation-history',
      // Conversation detail endpoint used when loading an existing thread from history
      conversationById:
        import.meta.env.VITE_SPRING_CONVERSATION_BY_ID_ENDPOINT || 'api/v1/conversations/{conversationId}',
      videoPageClipsCreate:
        import.meta.env.VITE_SPRING_VIDEO_PAGE_CLIPS_CREATE_ENDPOINT || 'api/v1/videos/page-clips',
      videoModels:
        import.meta.env.VITE_SPRING_VIDEO_MODELS_ENDPOINT || 'api/v1/videos/models',
      videoReferenceImages:
        import.meta.env.VITE_SPRING_VIDEO_REFERENCE_IMAGES_ENDPOINT || 'api/v1/videos/page-clips/reference-images',
      videoPageClipsRevise:
        import.meta.env.VITE_SPRING_VIDEO_PAGE_CLIPS_REVISE_ENDPOINT || 'api/v1/videos/page-clips/{jobId}/revise',
      videoPageClipsRender:
        import.meta.env.VITE_SPRING_VIDEO_PAGE_CLIPS_RENDER_ENDPOINT || 'api/v1/videos/page-clips/{jobId}/render',
      videoPageClipsCode:
        import.meta.env.VITE_SPRING_VIDEO_PAGE_CLIPS_CODE_ENDPOINT || 'api/v1/videos/page-clips/{jobId}/code',
      videoPageClipsById:
        import.meta.env.VITE_SPRING_VIDEO_PAGE_CLIPS_BY_ID_ENDPOINT || 'api/v1/videos/page-clips/{jobId}',
      videoPageClipsStream:
        import.meta.env.VITE_SPRING_VIDEO_PAGE_CLIPS_STREAM_ENDPOINT || 'api/v1/videos/page-clips/{jobId}/stream',
      videoBookSummaries:
        import.meta.env.VITE_SPRING_VIDEO_BOOK_SUMMARIES_ENDPOINT || 'api/v1/videos/book-summaries',
      videoPageClipsByBook:
        import.meta.env.VITE_SPRING_VIDEO_PAGE_CLIPS_BY_BOOK_ENDPOINT || 'api/v1/videos/books/{bookId}',
      movies: import.meta.env.VITE_SPRING_MOVIES_ENDPOINT || 'api/v1/movies',
      enterpriseCurrentUser:
        import.meta.env.VITE_SPRING_ENTERPRISE_CURRENT_USER_ENDPOINT || 'api/v1/me',
      enterpriseApiKey:
        import.meta.env.VITE_SPRING_ENTERPRISE_API_KEY_ENDPOINT || 'api/v1/apiKey',
      enterpriseAccountMembers:
        import.meta.env.VITE_SPRING_ENTERPRISE_ACCOUNT_MEMBERS_ENDPOINT || 'api/v1/enterprise/accounts/{accountId}/members',
      enterpriseEligibleUsers:
        import.meta.env.VITE_SPRING_ENTERPRISE_ELIGIBLE_USERS_ENDPOINT || 'api/v1/enterprise/accounts/{accountId}/eligibleUsers',
      enterpriseAccountMember:
        import.meta.env.VITE_SPRING_ENTERPRISE_ACCOUNT_MEMBER_ENDPOINT || 'api/v1/enterprise/accounts/{accountId}/members/{userId}',
      enterpriseAccountInvitations:
        import.meta.env.VITE_SPRING_ENTERPRISE_ACCOUNT_INVITATIONS_ENDPOINT || 'api/v1/enterprise/accounts/{accountId}/invitations',
      enterpriseReceivedInvitations:
        import.meta.env.VITE_SPRING_ENTERPRISE_RECEIVED_INVITATIONS_ENDPOINT || 'api/v1/enterprise/invitations',
      enterpriseInvitation:
        import.meta.env.VITE_SPRING_ENTERPRISE_INVITATION_ENDPOINT || 'api/v1/enterprise/invitations/{invitationId}',
      enterpriseOnboardingRequests:
        import.meta.env.VITE_SPRING_ENTERPRISE_ONBOARDING_REQUESTS_ENDPOINT || 'api/v1/enterpriseOnboardingRequest',
      enterpriseOnboardingMyRequests:
        import.meta.env.VITE_SPRING_ENTERPRISE_ONBOARDING_MY_REQUESTS_ENDPOINT || 'api/v1/enterpriseOnboardingRequest/mine',
      enterpriseOnboardingAdminRequests:
        import.meta.env.VITE_SPRING_ENTERPRISE_ONBOARDING_ADMIN_REQUESTS_ENDPOINT || 'api/v1/admin/enterpriseOnboardingRequest',
      enterpriseOnboardingAdminRequest:
        import.meta.env.VITE_SPRING_ENTERPRISE_ONBOARDING_ADMIN_REQUEST_ENDPOINT || 'api/v1/admin/enterpriseOnboardingRequest/{requestId}',
      knowledgeGroups: import.meta.env.VITE_SPRING_KNOWLEDGE_GROUPS_ENDPOINT || 'api/v1/accounts/{accountId}/knowledge-groups',
      websiteAgent: import.meta.env.VITE_SPRING_WEBSITE_AGENT_ENDPOINT || 'api/v1/accounts/{accountId}/website-agent',
      accountFileUpload: import.meta.env.VITE_SPRING_ACCOUNT_FILE_UPLOAD_ENDPOINT || 'api/v1/accounts/{accountId}/upload',
      accountFiles: import.meta.env.VITE_SPRING_ACCOUNT_FILES_ENDPOINT || 'api/v1/accounts/{accountId}/files',
      accountFile: import.meta.env.VITE_SPRING_ACCOUNT_FILE_ENDPOINT || 'api/v1/accounts/{accountId}/files/{fileId}',
      accountFileDelete: import.meta.env.VITE_SPRING_ACCOUNT_FILE_DELETE_ENDPOINT || 'api/v1/accounts/{accountId}/files/{fileId}',
      bookDeletionPreview: import.meta.env.VITE_SPRING_BOOK_DELETION_PREVIEW_ENDPOINT || 'api/v1/books/{bookId}/deletion-preview',
      accountFileContent: import.meta.env.VITE_SPRING_ACCOUNT_FILE_CONTENT_ENDPOINT || 'api/v1/accounts/{accountId}/files/{fileId}/content',
      accountFileReferences: import.meta.env.VITE_SPRING_ACCOUNT_FILE_REFERENCES_ENDPOINT || 'api/v1/accounts/{accountId}/files/{fileId}/references',
      accountFileVectorize: import.meta.env.VITE_SPRING_ACCOUNT_FILE_VECTORIZE_ENDPOINT || 'api/v1/accounts/{accountId}/files/{fileId}/vectorize',
      knowledgeDocumentPublication: import.meta.env.VITE_SPRING_KNOWLEDGE_DOCUMENT_PUBLICATION_ENDPOINT || 'api/v1/accounts/{accountId}/knowledge/documents/{documentId}/publication',
      accountFileImportUrl: import.meta.env.VITE_SPRING_ACCOUNT_FILE_IMPORT_URL_ENDPOINT || 'api/v1/accounts/{accountId}/files/import-url',
      accountFileExecution: import.meta.env.VITE_SPRING_ACCOUNT_FILE_EXECUTION_ENDPOINT || 'api/v1/accounts/{accountId}/files/{fileId}/executions/{executionId}',
      accountFileExecute: import.meta.env.VITE_SPRING_ACCOUNT_FILE_EXECUTE_ENDPOINT || 'api/v1/accounts/{accountId}/files/{fileId}/execute',
    },
  },
};

export const buildServiceUrl = (baseUrl, endpointPath) => {
  const base = normalizeBaseUrl(baseUrl);
  const path = normalizePath(endpointPath);
  if (!base) return `/${path}`;
  if (!path) return base;
  return `${base}/${path}`;
};
