import { apiService } from '@/services/ApiService';
import { SERVICE_ENDPOINTS } from '@/config/serviceEndpoints';

const path = (accountId) => {
  if (!accountId) throw new Error('Select a workspace to view collections.');
  return SERVICE_ENDPOINTS.spring.paths.knowledgeGroups.replace('{accountId}', encodeURIComponent(accountId));
};
const collection = (value) => {
  if (!value?.id || typeof value.name !== 'string' || !value.createdAt) {
    throw new Error('The server returned an invalid collection. Please try again.');
  }
  return { ...value, description: value.description || '', isSample: false };
};

// Spring uses one-based pagination. Fetch all pages for the library's local search.
export async function listKnowledgeGroups({ accountId, signal }) {
  const items = [];
  let page = 1;
  let totalPages;
  do {
    const result = await apiService.get(`${path(accountId)}?page=${page}&size=100`, { signal });
    if (!Array.isArray(result?.items) || !Number.isInteger(result?.page?.totalPages)
      || result.page.totalPages < 0 || result.page.number !== page) {
      throw new Error('Unable to read the collection list. Please try again.');
    }
    items.push(...result.items.map(collection));
    totalPages = result.page.totalPages;
    page += 1;
  } while (page <= totalPages);
  return [...new Map(items.map((item) => [item.id, item])).values()];
}

export async function createKnowledgeGroup({ accountId, name, description }) {
  return collection(await apiService.post(path(accountId), { name, description }));
}

export async function updateKnowledgeGroup({ accountId, groupId, name, description }) {
  if (!groupId) throw new Error('Choose a collection before editing it.');
  return collection(await apiService.patch(`${path(accountId)}/${encodeURIComponent(groupId)}`, { name, description }));
}

const deletionStatuses = ['QUEUED', 'DELETING', 'COMPLETED', 'FAILED'];
const deletionJob = (value, groupId) => {
  if (!value?.jobId || value.groupId !== groupId || !deletionStatuses.includes(value.status)) {
    throw new Error('Unable to read the collection deletion status.');
  }
  return value;
};

export const isKnowledgeGroupDeleting = (job) => ['QUEUED', 'DELETING'].includes(job?.status);

export async function deleteKnowledgeGroup({ accountId, groupId }) {
  if (!groupId) throw new Error('Choose a collection before deleting it.');
  const result = await apiService.delete(`${path(accountId)}/${encodeURIComponent(groupId)}`);
  return deletionJob(result, groupId);
}

export async function getKnowledgeGroupDeletion({ accountId, groupId, signal }) {
  try {
    const result = await apiService.get(`${path(accountId)}/${encodeURIComponent(groupId)}/deletion`, { signal });
    return deletionJob(result, groupId);
  } catch (error) {
    if (error.status === 404 && error.response?.message === 'No knowledge group deletion was found for this group') return null;
    throw error;
  }
}
