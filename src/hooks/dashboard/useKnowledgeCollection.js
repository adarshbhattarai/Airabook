import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { knowledgeCollectionsOptions } from '@/services/enterpriseQueries';

/** The knowledge collection Aira searches, and the part of the chat request that says so. */
const useKnowledgeCollection = (workspace, user) => {
  // Only enterprise workspaces have a knowledge base. Never fall back to the personal account here:
  // the backend checks workspace access for this ID.
  const knowledgeAccountId = workspace?.mode === 'enterprise' ? (workspace?.account?.id || '') : '';
  const [selectedCollectionId, setSelectedCollectionId] = useState('');
  const collectionsQuery = useQuery({
    ...knowledgeCollectionsOptions(user?.uid, knowledgeAccountId),
    enabled: Boolean(knowledgeAccountId && user?.uid),
  });
  const collections = collectionsQuery.data || [];
  const selectedCollection = collections.find((item) => item.id === selectedCollectionId) || null;
  const knowledgeRequest = knowledgeAccountId
    ? { workspaceAccountId: knowledgeAccountId, workspaceGroupId: selectedCollection?.id }
    : {};

  useEffect(() => {
    setSelectedCollectionId('');
  }, [knowledgeAccountId]);

  return { knowledgeAccountId, collectionsQuery, collections, selectedCollection, selectedCollectionId, setSelectedCollectionId, knowledgeRequest };
};

export default useKnowledgeCollection;
