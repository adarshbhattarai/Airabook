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
