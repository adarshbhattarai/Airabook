import { useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/components/ui/use-toast';
import { useWorkspace } from '@/context/WorkspaceContext';
import { accountFilesQueryKey, linkAccountFile, listAccountFiles, unlinkAccountFile } from '@/services/accountFilesService';

export const usePageFiles = ({
  bookId,
  chapterId,
  page,
}) => {
  const workspace = useWorkspace();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const uploadAccountId = workspace?.account?.id || workspace?.personalAccount?.id || '';
  const pageFileIdsRef = useRef(new Set());
  const [removingPageFileId, setRemovingPageFileId] = useState('');
  const accountFilesQuery = useQuery({
    queryKey: accountFilesQueryKey(uploadAccountId),
    queryFn: ({ signal }) => listAccountFiles({ accountId: uploadAccountId, signal }),
    enabled: !!uploadAccountId,
    staleTime: 30_000,
  });

  const attachedPageFiles = (accountFilesQuery.data || []).filter((file) => file.pageId === page?.id
    || file.references?.some((reference) => String(reference.type || reference.scope || '').toLowerCase() === 'page'
      && reference.bookId === bookId && reference.chapterId === chapterId && reference.pageId === page?.id));

  const removePageFile = async (file) => {
    const reference = file.references?.find((item) => String(item.type || item.scope || '').toLowerCase() === 'page'
      && item.bookId === bookId && item.chapterId === chapterId && item.pageId === page?.id);
    if (!reference?.id) {
      toast({ title: 'Cannot remove this attachment yet', description: 'The file API must return the page reference ID to remove this link.', variant: 'destructive' });
      return;
    }
    setRemovingPageFileId(file.id);
    try {
      await unlinkAccountFile({ accountId: uploadAccountId, fileId: file.id, referenceId: reference.id });
      queryClient.setQueryData(accountFilesQueryKey(uploadAccountId), (current = []) => current.map((item) => {
        if (item.id !== file.id) return item;
        const references = (item.references || []).filter((candidate) => candidate.id !== reference.id);
        const nextPage = references.find((candidate) => String(candidate.type || candidate.scope || '').toLowerCase() === 'page') || {};
        const nextConversation = references.find((candidate) => String(candidate.type || candidate.scope || '').toLowerCase() === 'conversation') || {};
        return {
          ...item,
          references,
          scope: nextPage.type || nextConversation.type || (references.length ? item.scope : 'library'),
          bookId: nextPage.bookId || '',
          chapterId: nextPage.chapterId || '',
          pageId: nextPage.pageId || '',
          conversationId: nextConversation.conversationId || '',
        };
      }));
    } catch (error) {
      toast({ title: 'Could not remove the page attachment', description: error?.message || 'Try again.', variant: 'destructive' });
    } finally {
      setRemovingPageFileId('');
    }
  };

  const attachPageFiles = (files) => {
    files.forEach((file) => {
      if (!file?.id || pageFileIdsRef.current.has(file.id) || !page?.id || page.id.startsWith('temp_')) return;
      pageFileIdsRef.current.add(file.id);
      const reference = { type: 'page', bookId, chapterId, pageId: page.id };
      void linkAccountFile({ accountId: uploadAccountId, fileId: file.id, reference })
        .then((response) => {
          const linked = response?.data || response || {};
          const linkedReference = linked.reference
            || linked.references?.find((item) => item.type === 'page' && item.pageId === page.id)
            || (String(linked.type || '').toLowerCase() === 'page' ? linked : {});
          const referenceWithId = { ...reference, ...linkedReference, id: linkedReference.id || linked.referenceId || null };
          queryClient.setQueryData(accountFilesQueryKey(uploadAccountId), (current = []) => [
            ...current.filter((item) => item.id !== file.id),
            { ...file, ...reference, scope: 'page', references: [...(file.references || []), referenceWithId] },
          ]);
        })
        .catch((error) => {
          pageFileIdsRef.current.delete(file.id);
          toast({ title: 'File uploaded, but not attached', description: error?.message || 'Retry the page attachment from My files.', variant: 'destructive' });
        });
    });
  };

  return {
    uploadAccountId,
    attachedPageFiles,
    removingPageFileId,
    removePageFile,
    attachPageFiles,
  };
};
