import { useEffect, useMemo, useRef, useState } from 'react';
import { useQueries, useQueryClient } from '@tanstack/react-query';
import { canIndexKnowledgeFile, getKnowledgeFileStatus } from '@/components/knowledge/knowledgeFileDisplay';
import { getAccountFile, retryAccountFileVectorization, vectorizeAccountFile } from '@/services/accountFilesService';
import { knowledgeFilesOptions } from '@/services/enterpriseQueries';

const detailKey = (uid, accountId, fileId) => ['enterprise-knowledge-file-indexing', uid, String(accountId), fileId];
const isUnavailable = (error) => [401, 403, 404].includes(error?.status);

export default function useKnowledgeFileIndexing({ uid, accountId, files, canManage }) {
  const client = useQueryClient();
  const listKey = useMemo(() => knowledgeFilesOptions(uid, accountId).queryKey, [uid, accountId]);
  const inFlight = useRef(new Map());
  const [requests, setRequests] = useState({});
  const eligibleFiles = files.filter(canIndexKnowledgeFile);
  const eligibleIds = new Set(eligibleFiles.map(({ id }) => id));
  const activeFiles = eligibleFiles.filter((file) => getKnowledgeFileStatus(file) === 'processing');
  const checks = useQueries({
    queries: activeFiles.map((file) => ({
      queryKey: detailKey(uid, accountId, file.id),
      queryFn: async ({ signal }) => {
        try {
          const current = await getAccountFile({ accountId, fileId: file.id, signal });
          if (current.id !== file.id || !current.vectorization?.status) throw new Error('Indexing status is unavailable for this file.');
          return current;
        } catch (error) {
          if (isUnavailable(error)) void client.invalidateQueries({ queryKey: listKey, exact: true });
          throw error;
        }
      },
      staleTime: 0,
      retry: false,
      refetchInterval: (query) => {
        if (isUnavailable(query.state.error)) return false;
        return getKnowledgeFileStatus(query.state.data || file) === 'processing' ? 3000 : false;
      },
    })),
  });
  const checkById = new Map(activeFiles.map((file, index) => [file.id, checks[index]]));

  useEffect(() => {
    const controllers = inFlight.current;
    return () => {
      if (controllers.size) void client.invalidateQueries({ queryKey: listKey, exact: true, refetchType: 'none' });
      for (const controller of controllers.values()) controller.abort();
      controllers.clear();
    };
  }, [client, listKey]);

  useEffect(() => {
    const updates = new Map(checks.filter((check) => check.isSuccess).map(({ data }) => [data.id, data.vectorization]));
    if (!updates.size) return;
    const cached = client.getQueryData(listKey);
    const next = cached?.map((file) => {
      const vectorization = updates.get(file.id);
      // A background read must never restore a deleted file or overwrite a terminal status.
      if (!vectorization || getKnowledgeFileStatus(file) !== 'processing'
        || file.vectorization.status === vectorization.status) return file;
      return { ...file, vectorization };
    });
    if (next?.some((file, index) => file !== cached[index])) client.setQueryData(listKey, next);
  }, [checks, client, listKey]);

  const submit = async (file) => {
    const state = getKnowledgeFileStatus(file);
    if (!canManage || !eligibleIds.has(file.id) || !['uploaded', 'attention'].includes(state)
      || inFlight.current.has(file.id)) return;
    const controller = new AbortController();
    const { signal } = controller;
    inFlight.current.set(file.id, controller);
    setRequests((previous) => ({ ...previous, [file.id]: { pending: true } }));
    let errorMessage = '';
    try {
      const request = state === 'attention' ? retryAccountFileVectorization : vectorizeAccountFile;
      const result = await request({ accountId, fileId: file.id, signal });
      const vectorization = { enabled: true, status: result?.status };
      if (result?.fileId !== file.id || getKnowledgeFileStatus({ vectorization }) === 'uploaded') {
        throw new Error('The server could not confirm the indexing request.');
      }
      const fileKey = detailKey(uid, accountId, file.id);
      await Promise.all([listKey, fileKey].map((queryKey) => client.cancelQueries({ queryKey, exact: true })));
      if (signal.aborted) return;
      // Clear the previous attempt's cached metadata before polling the new job.
      client.removeQueries({ queryKey: fileKey, exact: true });
      client.setQueryData(listKey, (previous) => previous?.map((item) => item.id === file.id ? { ...item, vectorization } : item));
      if (getKnowledgeFileStatus({ vectorization }) !== 'processing') void client.invalidateQueries({ queryKey: listKey, exact: true });
    } catch (error) {
      if (!signal.aborted) {
        errorMessage = error?.response?.message || error?.message || 'Could not start indexing.';
        void client.invalidateQueries({ queryKey: listKey, exact: true });
      }
    } finally {
      inFlight.current.delete(file.id);
      if (!signal.aborted) setRequests((previous) => ({ ...previous, [file.id]: { error: errorMessage } }));
    }
  };

  return (file) => {
    const check = checkById.get(file.id);
    const canSubmit = canManage && eligibleIds.has(file.id);
    return {
      ...requests[file.id],
      submit: canSubmit ? () => void submit(file) : undefined,
      retryStatus: check?.isError ? () => void check.refetch() : undefined,
      checking: check?.isFetching,
    };
  };
}
