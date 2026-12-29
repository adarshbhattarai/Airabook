import { useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { setKnowledgeDocumentPublication } from '@/services/accountFilesService';
import { knowledgeFilesOptions } from '@/services/enterpriseQueries';

// Per-file "Use in chatbot" approval. Spring resets approval when a file is re-uploaded.
export default function useKnowledgeFilePublication({ uid, accountId, canManage }) {
  const client = useQueryClient();
  const listKey = useMemo(() => knowledgeFilesOptions(uid, accountId).queryKey, [uid, accountId]);
  const inFlight = useRef(new Set());
  const [requests, setRequests] = useState({});

  const submit = async (file, published) => {
    const documentId = file.vectorization?.documentId;
    if (!canManage || !documentId || inFlight.current.has(file.id)) return;
    inFlight.current.add(file.id);
    setRequests((previous) => ({ ...previous, [file.id]: { pending: true } }));
    let errorMessage = '';
    try {
      const result = await setKnowledgeDocumentPublication({ accountId, documentId, published });
      if (result?.id !== documentId || result?.published !== published) {
        throw new Error('The server could not confirm the chatbot change.');
      }
      await client.cancelQueries({ queryKey: listKey, exact: true });
      client.setQueryData(listKey, (previous) => previous?.map((item) => item.id === file.id
        ? { ...item, vectorization: { ...item.vectorization, published } } : item));
    } catch (error) {
      errorMessage = error?.response?.message || error?.message || 'Could not update chatbot access.';
      void client.invalidateQueries({ queryKey: listKey, exact: true });
    } finally {
      inFlight.current.delete(file.id);
      setRequests((previous) => ({ ...previous, [file.id]: { error: errorMessage } }));
    }
  };

  return (file) => ({
    ...requests[file.id],
    submit: canManage && file.vectorization?.documentId ? (published) => void submit(file, published) : undefined,
  });
}
