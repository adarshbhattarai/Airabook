import { useEffect, useRef, useState } from 'react';
import { useQueries, useQueryClient } from '@tanstack/react-query';
import { deleteKnowledgeGroup, getKnowledgeGroupDeletion, isKnowledgeGroupDeleting } from '@/services/knowledgeGroupsService';

const statusKey = (uid, accountId, groupId) => ['enterprise-knowledge-group-deletion', uid, accountId, groupId];

function readTrackedGroups(key) {
  try {
    const ids = JSON.parse(sessionStorage.getItem(key) || '[]');
    if (Array.isArray(ids)) return [...new Set(ids.filter((id) => typeof id === 'string' && id))];
  } catch {
    // The detail view can look up its deletion job when session storage is unavailable.
  }
  return [];
}

export default function useKnowledgeGroupDeletions({ uid, accountId, collectionId, enabled, onComplete, onFailed }) {
  const client = useQueryClient();
  const storageKey = `airabook:knowledge-collection-deletions:${uid}:${accountId}`;
  const [trackedIds, setTrackedIds] = useState(() => readTrackedGroups(storageKey));
  const lastStatus = useRef(new Map());
  const ids = [...new Set([...trackedIds, ...(collectionId ? [collectionId] : [])])];

  const checks = useQueries({
    queries: ids.map((groupId) => ({
      queryKey: statusKey(uid, accountId, groupId),
      queryFn: ({ signal }) => getKnowledgeGroupDeletion({ accountId, groupId, signal }),
      enabled,
      staleTime: 0,
      retry: false,
      refetchInterval: (query) => isKnowledgeGroupDeleting(query.state.data) ? 3000 : false,
    })),
  });
  const statusByGroup = new Map(ids.map((id, index) => [id, checks[index]]));

  useEffect(() => {
    try {
      if (trackedIds.length) sessionStorage.setItem(storageKey, JSON.stringify(trackedIds));
      else sessionStorage.removeItem(storageKey);
    } catch {
      // Once a collection is opened, polling still works without session storage.
    }
  }, [storageKey, trackedIds]);

  useEffect(() => {
    if (!enabled) return;
    const next = new Set(trackedIds);
    for (const [index, groupId] of ids.entries()) {
      const job = checks[index].data;
      if (job === undefined) continue;
      if (job === null) {
        next.delete(groupId);
        lastStatus.current.delete(groupId);
        continue;
      }
      const previousStatus = lastStatus.current.get(groupId);
      lastStatus.current.set(groupId, job.status);
      if (job.status !== 'COMPLETED') next.add(groupId);
      if (job.status === 'FAILED' && previousStatus !== job.status) onFailed();
      if (job.status === 'COMPLETED' && previousStatus !== job.status) {
        void onComplete(groupId).then(() => setTrackedIds((previous) => previous.filter((id) => id !== groupId)));
      }
    }
    if (next.size !== trackedIds.length || trackedIds.some((id) => !next.has(id))) setTrackedIds([...next]);
  }, [checks, enabled, ids, onComplete, onFailed, trackedIds]);

  const requestDeletion = async (groupId) => {
    const queryKey = statusKey(uid, accountId, groupId);
    const job = await deleteKnowledgeGroup({ accountId, groupId });
    await client.cancelQueries({ queryKey, exact: true });
    client.setQueryData(queryKey, job);
    setTrackedIds((previous) => previous.includes(groupId) ? previous : [...previous, groupId]);
  };

  return { statusByGroup, trackedIds, requestDeletion };
}
