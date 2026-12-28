import React, { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useQueryClient } from '@tanstack/react-query';
import AccountFileDeleteDialog from '@/components/files/AccountFileDeleteDialog';
import { useToast } from '@/components/ui/use-toast';
import { knowledgeFilesOptions } from '@/services/enterpriseQueries';
import { accountFilesQueryKey, deleteAccountFile, isAccountFileCleanupPending } from '@/services/accountFilesService';

/** Deletes a document after a confirmation and takes it out of the cached lists. */
export default function useKnowledgeFileDeletion({ uid, account, heading }) {
  const client = useQueryClient();
  const { toast } = useToast();
  const fileOptions = knowledgeFilesOptions(uid, account.id);
  const deleteTrigger = useRef(null);
  const deleteInFlight = useRef(false);
  const [fileToDelete, setFileToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const requestFileDeletion = (file, trigger) => {
    if (file.canDelete !== true || deleteInFlight.current) return;
    deleteTrigger.current = trigger;
    setDeleteError('');
    setFileToDelete(file);
  };

  const confirmFileDeletion = async () => {
    if (!fileToDelete || deleteInFlight.current) return;
    const { id, name } = fileToDelete;
    deleteInFlight.current = true;
    setDeleting(true);
    setDeleteError('');
    try {
      let cleanupPending = false;
      try {
        await deleteAccountFile({ accountId: account.id, fileId: id });
      } catch (error) {
        if (!isAccountFileCleanupPending(error)) throw error;
        cleanupPending = true;
      }

      const fileKeys = [fileOptions.queryKey, accountFilesQueryKey(account.id)];
      // Cancel reads started before the delete so they cannot restore the removed record.
      await Promise.all(fileKeys.map((queryKey) => client.cancelQueries({ queryKey, exact: true })));
      flushSync(() => {
        setFileToDelete(null);
        for (const queryKey of fileKeys) {
          client.setQueryData(queryKey, (previous) => previous?.filter((file) => file.id !== id));
        }
      });
      for (const queryKey of fileKeys) void client.invalidateQueries({ queryKey, exact: true });

      toast(cleanupPending
        ? { title: 'File removed', description: `“${name}” is hidden while storage cleanup finishes.` }
        : { title: 'File deleted', description: `“${name}” was permanently deleted.` });
    } catch (error) {
      setDeleteError(error?.response?.message || error?.message || 'Could not delete this file.');
    } finally {
      deleteInFlight.current = false;
      setDeleting(false);
    }
  };

  const deleteDialog = <AccountFileDeleteDialog
    file={fileToDelete} deleting={deleting} error={deleteError}
    onCancel={() => { if (!deleteInFlight.current) setFileToDelete(null); }}
    onConfirm={confirmFileDeletion}
    onCloseAutoFocus={(event) => {
      event.preventDefault();
      const trigger = deleteTrigger.current;
      if (trigger?.isConnected) trigger.focus();
      else heading.current?.focus();
      deleteTrigger.current = null;
    }}
  />;

  return { requestFileDeletion, deleteDialog };
}
