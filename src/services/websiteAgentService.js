import { SERVICE_ENDPOINTS } from '@/config/serviceEndpoints';
import { apiService } from '@/services/ApiService';

const pathFor = (accountId) => {
  if (!accountId) throw new Error('Select an Enterprise workspace to configure its agent.');
  return SERVICE_ENDPOINTS.spring.paths.websiteAgent.replace('{accountId}', encodeURIComponent(accountId));
};

export const websiteAgentKey = (uid, accountId) => ['enterprise-website-agent', uid, String(accountId)];

export const getWebsiteAgent = ({ accountId, signal }) => apiService.get(pathFor(accountId), { signal });

export const previewWebsiteAgent = ({ accountId, configuration, message, history = [], signal }) => apiService.post(
  `${pathFor(accountId)}/preview`, { configuration, message, history }, { signal },
);

export const publishWebsiteAgent = ({ accountId, request, idempotencyKey, signal }) => apiService.post(
  `${pathFor(accountId)}/publications`, request,
  { headers: { 'Idempotency-Key': idempotencyKey }, signal },
);

const testQuestionPath = (accountId, id) => `${pathFor(accountId)}/test-questions${id ? `/${encodeURIComponent(id)}` : ''}`;
const testRunPath = (accountId, id) => `${pathFor(accountId)}/test-runs${id ? `/${encodeURIComponent(id)}` : ''}`;

export const listTestQuestions = ({ accountId, signal }) => apiService.get(testQuestionPath(accountId), { signal });

export const createTestQuestion = ({ accountId, question }) => apiService.post(testQuestionPath(accountId), question);

export const updateTestQuestion = ({ accountId, id, question }) => apiService.put(testQuestionPath(accountId, id), question);

export const deleteTestQuestion = ({ accountId, id }) => apiService.delete(testQuestionPath(accountId, id));

export const startTestRun = ({ accountId, configuration }) => apiService.post(testRunPath(accountId), { configuration });

export const listTestRuns = ({ accountId, signal }) => apiService.get(testRunPath(accountId), { signal });

export const getTestRun = ({ accountId, id, signal }) => apiService.get(testRunPath(accountId, id), { signal });
