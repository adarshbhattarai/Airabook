import React, { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/components/ui/use-toast';
import { KnowledgeCollectionDeleteDialog, KnowledgeCollectionDeletionAction } from '@/components/knowledge/KnowledgeCollectionDeletion';
import useKnowledgeGroupDeletions from '@/hooks/useKnowledgeGroupDeletions';
import { knowledgeCollectionsOptions, knowledgeFilesOptions } from '@/services/enterpriseQueries';
import { accountFilesQueryKey } from '@/services/accountFilesService';

/** Deletes collections: the confirmation, the running deletions, and the cached lists they change. */
export default function useKnowledgeCollectionDeletion({ uid, account, collections, collectionId, enabled, canManageCollections, heading, setParams }) {
  const client = useQueryClient();
  const { toast } = useToast();
  const options = knowledgeCollectionsOptions(uid, account.id);
  const fileOptions = knowledgeFilesOptions(uid, account.id);
  const displayedCollectionId = useRef(collectionId);
  displayedCollectionId.current = collectionId;
  const collectionDeleteTrigger = useRef(null);
  const collectionDeleteInFlight = useRef(false);
  const [collectionToDelete, setCollectionToDelete] = useState(null);
  const [submittingCollectionDeletion, setSubmittingCollectionDeletion] = useState(false);
  const [collectionDeleteError, setCollectionDeleteError] = useState('');

  const onCollectionDeleted = async (groupId) => {
    const accountFileKey = accountFilesQueryKey(account.id);
    const queryKeys = [options.queryKey, fileOptions.queryKey, accountFileKey];
    await Promise.all(queryKeys.map((queryKey) => client.cancelQueries({ queryKey, exact: true })));
    client.setQueryData(options.queryKey, (previous) => previous?.filter((collection) => collection.id !== groupId));
    for (const queryKey of [fileOptions.queryKey, accountFileKey]) {
      client.setQueryData(queryKey, (previous) => previous?.filter((file) => file.groupId !== groupId));
    }
    if (heading.current) {
      if (displayedCollectionId.current === groupId) {
        setParams((previous) => {
          const next = new URLSearchParams(previous);
          next.delete('collectionId');
          return next;
        }, { replace: true });
      }
      toast({ title: 'Collection deleted', description: 'The collection and all its files were permanently deleted.' });
    }
    for (const queryKey of queryKeys) void client.invalidateQueries({ queryKey, exact: true });
  };

  const { statusByGroup, trackedIds, requestDeletion } = useKnowledgeGroupDeletions({
    uid, accountId: account.id, enabled,
    collectionId: collections.some(({ id }) => id === collectionId) ? collectionId : null,
    onComplete: onCollectionDeleted,
    onFailed: () => void client.invalidateQueries({ queryKey: fileOptions.queryKey, exact: true }),
  });
  const collectionLocked = (id) => trackedIds.includes(id) || !!statusByGroup.get(id)?.data;

  const openCollectionDeletion = (collection, trigger, retry) => {
    if (!canManageCollections || collectionDeleteInFlight.current) return;
    collectionDeleteTrigger.current = trigger;
    setCollectionDeleteError('');
    setCollectionToDelete({ collection, retry });
  };

  const confirmCollectionDeletion = async () => {
    if (!collectionToDelete || !canManageCollections || collectionDeleteInFlight.current) return;
    collectionDeleteInFlight.current = true;
    setSubmittingCollectionDeletion(true);
    setCollectionDeleteError('');
    try {
      await requestDeletion(collectionToDelete.collection.id);
      setCollectionToDelete(null);
    } catch (error) {
      setCollectionDeleteError(error?.response?.message || error?.message || 'Could not delete this collection.');
    } finally {
      collectionDeleteInFlight.current = false;
      setSubmittingCollectionDeletion(false);
    }
  };

  const deletionAction = (collection, asMenu = false) => <KnowledgeCollectionDeletionAction
    collection={collection} check={statusByGroup.get(collection.id)} tracked={trackedIds.includes(collection.id)}
    canManage={canManageCollections} onDelete={openCollectionDeletion} asMenu={asMenu}
  />;
  const deleteDialog = <KnowledgeCollectionDeleteDialog
    target={collectionToDelete} submitting={submittingCollectionDeletion} error={collectionDeleteError}
    onCancel={() => { if (!collectionDeleteInFlight.current) setCollectionToDelete(null); }}
    onConfirm={confirmCollectionDeletion}
    onCloseAutoFocus={(event) => {
      event.preventDefault();
      const trigger = collectionDeleteTrigger.current;
      if (trigger?.isConnected) trigger.focus();
      else heading.current?.focus();
      collectionDeleteTrigger.current = null;
    }}
  />;

  return { collectionLocked, deletionAction, deleteDialog };
}
