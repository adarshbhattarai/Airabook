import React, { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, FileText, FolderOpen, LayoutGrid, List, Search } from 'lucide-react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { useWorkspace } from '@/context/WorkspaceContext';
import { Card } from '@/components/ui/card';
import { LoadingRegion, Skeleton, SkeletonCardGrid } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/ui/use-toast';
import AccountFileDeleteDialog from '@/components/files/AccountFileDeleteDialog';
import CreateCollectionDialog from '@/components/knowledge/CreateCollectionDialog';
import KnowledgeFilesPreview, { KnowledgeFileSummary } from '@/components/knowledge/KnowledgeFilesPreview';
import KnowledgeUploadDialog from '@/components/knowledge/KnowledgeUploadDialog';
import KnowledgeCollectionDetail from '@/components/knowledge/KnowledgeCollectionDetail';
import { KnowledgeCollectionDeleteDialog, KnowledgeCollectionDeletionAction } from '@/components/knowledge/KnowledgeCollectionDeletion';
import useKnowledgeGroupDeletions from '@/hooks/useKnowledgeGroupDeletions';
import useKnowledgeFileIndexing from '@/hooks/useKnowledgeFileIndexing';
import useKnowledgeFilePublication from '@/hooks/useKnowledgeFilePublication';
import { knowledgeCollectionsOptions, knowledgeFilesOptions } from '@/services/enterpriseQueries';
import { createKnowledgeGroup, updateKnowledgeGroup } from '@/services/knowledgeGroupsService';
import {
  accountFilesQueryKey, deleteAccountFile, isAccountFileCleanupPending, uploadAccountFile,
} from '@/services/accountFilesService';

const formatDate = (value) => new Intl.DateTimeFormat(undefined, {
  month: 'short', day: 'numeric', year: 'numeric',
}).format(new Date(value));

// Spring also returns 404 when a workspace is no longer visible to this user.
const isWorkspaceAccessError = (error) => [401, 403, 404].includes(error?.status);

function KnowledgeBaseWorkspace({ account }) {
  const { user } = useAuth();
  const client = useQueryClient();
  const { toast } = useToast();
  const canManageCollections = ['OWNER', 'ADMIN'].includes(account.role);
  const options = knowledgeCollectionsOptions(user?.uid, account.id);
  const collectionsQuery = useQuery(options);
  const hasCollectionData = !!collectionsQuery.data && !isWorkspaceAccessError(collectionsQuery.error);
  const collections = hasCollectionData ? collectionsQuery.data : [];
  const fileOptions = knowledgeFilesOptions(user?.uid, account.id);
  const filesQuery = useQuery({ ...fileOptions, enabled: hasCollectionData });
  const fileAccessDenied = isWorkspaceAccessError(filesQuery.error);
  const hasFileData = hasCollectionData && !!filesQuery.data && !fileAccessDenied;
  const [params, setParams] = useSearchParams();
  const collectionId = params.get('collectionId');
  const displayedCollectionId = useRef(collectionId);
  displayedCollectionId.current = collectionId;
  const heading = useRef(null);
  const collectionDeleteTrigger = useRef(null);
  const collectionDeleteInFlight = useRef(false);
  const [collectionToDelete, setCollectionToDelete] = useState(null);
  const [submittingCollectionDeletion, setSubmittingCollectionDeletion] = useState(false);
  const [collectionDeleteError, setCollectionDeleteError] = useState('');
  const deleteTrigger = useRef(null);
  const deleteInFlight = useRef(false);
  const [fileToDelete, setFileToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [search, setSearch] = useState('');
  const [collectionView, setCollectionView] = useState('grid');
  const listView = collectionView === 'list';
  const [announcement, setAnnouncement] = useState('');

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
    uid: user?.uid, accountId: account.id, enabled: hasCollectionData,
    collectionId: collections.some(({ id }) => id === collectionId) ? collectionId : null,
    onComplete: onCollectionDeleted,
    onFailed: () => void client.invalidateQueries({ queryKey: fileOptions.queryKey, exact: true }),
  });
  const collectionLocked = (id) => trackedIds.includes(id) || !!statusByGroup.get(id)?.data;
  const uploadCollections = collections.filter(({ id }) => !collectionLocked(id));
  const visibleGroups = new Set(collections.map(({ id }) => id));
  const files = hasFileData ? filesQuery.data
    .filter((file) => visibleGroups.has(file.groupId))
    .map((file) => file.canDelete && collectionLocked(file.groupId) ? { ...file, canDelete: false } : file) : [];
  const indexingFor = useKnowledgeFileIndexing({
    uid: user?.uid,
    accountId: account.id,
    files: files.filter((file) => !collectionLocked(file.groupId)),
    canManage: ['OWNER', 'ADMIN', 'MEMBER'].includes(account.role),
  });
  // Approving files for public website visitors needs workspace update rights on Spring.
  const publicationFor = useKnowledgeFilePublication({
    uid: user?.uid,
    accountId: account.id,
    canManage: canManageCollections,
  });
  const fileCounts = new Map();
  for (const file of files) fileCounts.set(file.groupId, (fileCounts.get(file.groupId) || 0) + 1);

  const query = search.trim().toLowerCase();
  const filtered = collections.filter((collection) => `${collection.name} ${collection.description}`.toLowerCase().includes(query));
  const collectionPath = (id) => {
    const next = new URLSearchParams(params);
    if (id === null) next.delete('collectionId');
    else next.set('collectionId', id);
    return `/v2/enterprise-home/knowledge-base?${next}`;
  };
  useEffect(() => { if (collectionId === null) heading.current?.focus(); }, [collectionId]);

  const updateCachedList = async (update, message) => {
    // A list request started before the save may contain older values.
    await client.cancelQueries({ queryKey: options.queryKey, exact: true });
    // Keep the renamed card mounted and update the trigger before the dialog restores focus.
    flushSync(() => {
      setSearch('');
      setAnnouncement(message);
      client.setQueryData(options.queryKey, (previous) => previous && update(previous));
    });
  };

  const createCollection = async ({ name, description }) => {
    const created = await createKnowledgeGroup({ accountId: account.id, name, description });
    await updateCachedList(
      (previous) => [created, ...previous.filter((item) => item.id !== created.id)],
      `“${created.name}” created.`,
    );
  };

  const saveCollection = async (groupId, changes) => {
    const updated = await updateKnowledgeGroup({ accountId: account.id, groupId, ...changes });
    await updateCachedList(
      (previous) => previous.map((item) => item.id === groupId ? updated : item),
      `“${updated.name}” updated.`,
    );
  };

  const uploadFile = async ({ file, groupId, signal }) => {
    try {
      const saved = await uploadAccountFile({ accountId: account.id, file, groupId, signal });
      if (!saved.id || saved.groupId !== groupId) {
        throw new Error('The server could not confirm which collection received this file.');
      }
      await client.cancelQueries({ queryKey: fileOptions.queryKey, exact: true });
      client.setQueryData(fileOptions.queryKey, (previous) => previous && [
        saved, ...previous.filter(({ id }) => id !== saved.id),
      ]);
      if (!client.getQueryData(fileOptions.queryKey)) {
        void client.invalidateQueries({ queryKey: fileOptions.queryKey, exact: true });
      }
    } catch (error) {
      void client.invalidateQueries({ queryKey: fileOptions.queryKey, exact: true });
      throw error;
    }
  };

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

  const collectionDeletionAction = (collection, asMenu = false) => <KnowledgeCollectionDeletionAction
    collection={collection} check={statusByGroup.get(collection.id)} tracked={trackedIds.includes(collection.id)}
    canManage={canManageCollections} onDelete={openCollectionDeletion} asMenu={asMenu}
  />;
  const collectionDeleteDialog = <KnowledgeCollectionDeleteDialog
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

  const collectionLoading = <SkeletonCardGrid label="Loading collections…" className={listView ? 'sm:grid-cols-1 xl:grid-cols-1' : ''} />;
  const collectionError = collectionsQuery.isError && (
    <Card className="p-5">
      <p role="alert" className="text-destructive">{hasCollectionData
        ? 'Unable to refresh collections. Showing the last loaded list.'
        : 'Unable to load collections. Please try again.'}</p>
      <Button variant="outline" className="mt-3" disabled={collectionsQuery.isFetching} onClick={() => void collectionsQuery.refetch()}>Retry collections</Button>
    </Card>
  );
  const collectionState = !hasCollectionData && (collectionsQuery.isPending ? collectionLoading : collectionError);
  const refreshNotice = hasCollectionData && collectionError;
  const fileError = filesQuery.isError && (
    <Card className="mb-5 p-5">
      <p role="alert" className="text-destructive">{hasFileData
        ? 'Unable to refresh documents. Showing the last loaded list.'
        : 'Unable to load documents. Please try again.'}</p>
      <Button variant="outline" className="mt-3" disabled={filesQuery.isFetching} onClick={() => void filesQuery.refetch()}>Retry documents</Button>
    </Card>
  );
  const fileState = filesQuery.isPending
    ? <LoadingRegion label="Loading documents…" className="mb-5 grid gap-4 sm:grid-cols-3">{[0, 1, 2].map((item) => <Card key={item} className="p-5"><Skeleton className="h-3.5 w-24" /><Skeleton className="mt-3 h-7 w-12" /></Card>)}</LoadingRegion>
    : fileError;

  if (collectionId !== null) {
    const collection = collections.find((item) => item.id === collectionId);
    if (collectionState || (!collection && collectionsQuery.isFetching)) {
      return <div className="p-6">{collectionState || collectionLoading}</div>;
    }
    return <>
      {refreshNotice && <div className="px-6 pt-6">{refreshNotice}</div>}
      <KnowledgeCollectionDetail key={collectionId} collection={collection}
        workspaceFiles={files} hasFileData={hasFileData} fileState={fileState}
        collectionPath={collectionPath} account={account} collections={collections} heading={heading}
        deletionAction={collection && collectionDeletionAction(collection, true)} indexingFor={indexingFor}
        publicationFor={publicationFor} onDeleteFile={requestFileDeletion}
        onUploadFile={fileAccessDenied || collectionLocked(collectionId) ? undefined : uploadFile}
        onSaveCollection={canManageCollections && !collectionLocked(collectionId) ? saveCollection : undefined} />
      {deleteDialog}
      {collectionDeleteDialog}
    </>;
  }

  return (
    <div className="mx-auto max-w-[1480px] px-5 py-7 sm:px-8 sm:py-9 xl:px-12">
      <div className="mb-7 flex flex-col items-start justify-between gap-4 sm:flex-row">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold uppercase tracking-[0.16em] text-primary">Enterprise workspace</p>
          <h1 ref={heading} tabIndex={-1} className="mt-2 text-2xl font-semibold tracking-[-0.035em] text-foreground focus:outline-none sm:text-3xl">Knowledge Base</h1>
          <p className="mt-2 text-base text-muted-foreground">Organize source documents into collections for your team’s knowledge.</p>
          <p className="mt-1 break-words text-base text-muted-foreground">{account.name}</p>
        </div>
        {!fileAccessDenied && <KnowledgeUploadDialog collections={uploadCollections} onUploadFile={uploadFile} />}
      </div>

      <p role="status" className="sr-only">{announcement}</p>

      {hasCollectionData && <>{fileState}{hasFileData && <KnowledgeFileSummary files={files} />}</>}

      <section aria-labelledby="knowledge-collections-heading">
        <div className="mb-5 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <h2 id="knowledge-collections-heading" className="text-lg font-semibold text-foreground">Collections <span className="ml-1 text-sm font-normal text-muted-foreground">({collections.length})</span></h2>
          <div className="flex flex-wrap items-center gap-3">
            <div role="group" aria-label="Collection view" className="inline-flex overflow-hidden rounded-full border border-border bg-background">
              {[['list', 'List view', List], ['grid', 'Grid view', LayoutGrid]].map(([value, label, Icon]) => (
                <button key={value} type="button" aria-label={label} title={label} aria-pressed={collectionView === value} onClick={() => setCollectionView(value)}
                  className={`inline-flex h-10 min-w-14 items-center justify-center gap-1.5 px-3 transition-colors focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${value === 'grid' ? 'border-l border-border' : ''} ${collectionView === value ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-muted hover:text-foreground'}`}>
                  {collectionView === value && <Check aria-hidden="true" className="h-3.5 w-3.5" />}<Icon aria-hidden="true" className="h-4 w-4" />
                </button>
              ))}
            </div>
            {canManageCollections && <CreateCollectionDialog collections={collections} onCreate={createCollection} disabled={!hasCollectionData} />}
          </div>
        </div>
        <div className="relative mb-5 w-full sm:max-w-xs">
          <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input type="search" aria-label="Search collections" placeholder="Search collections…" value={search} onChange={(event) => setSearch(event.target.value)} className="pl-9" />
        </div>

        {refreshNotice && <div className="mb-5">{refreshNotice}</div>}
        {collectionState || (filtered.length ? <div className={listView ? 'grid grid-cols-1 gap-3' : 'grid gap-4 sm:grid-cols-2 xl:grid-cols-3'}>
          {filtered.map((collection) => (
            <Card key={collection.id} as="article" aria-label={collection.name} className={`flex min-w-0 flex-col transition-colors hover:border-primary/40 ${listView ? 'lg:flex-row' : ''}`}>
              <Link to={collectionPath(collection.id)} aria-label={`Open ${collection.name}`} className={`flex min-w-0 flex-1 rounded-2xl p-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:p-6 ${listView ? 'flex-wrap items-center gap-4 sm:flex-nowrap sm:gap-5' : 'flex-col'}`}>
              <div className={listView ? 'flex shrink-0 flex-col items-center gap-2' : 'mb-4 flex items-center justify-between gap-3'}>
                <svg aria-hidden="true" viewBox="0 0 80 64" className={listView ? 'h-10 w-12 shrink-0' : 'h-16 w-20 shrink-0'}>
                  <path d="M0 12a8 8 0 0 1 8-8h20l10 10h34a8 8 0 0 1 8 8v34H0Z" className="fill-amber-500" />
                  <rect x="0" y="12" width="80" height="52" rx="8" className="fill-amber-400" />
                </svg>
              </div>
              <div className={listView ? 'min-w-0 flex-1 basis-32 [overflow-wrap:anywhere]' : 'min-w-0'}>
                <h3 className="break-words text-base font-semibold text-foreground">{collection.name}</h3>
                <p className="mt-2 whitespace-pre-wrap break-words text-base leading-7 text-muted-foreground">{collection.description || 'No description provided.'}</p>
              </div>
              <div className={listView ? 'w-full shrink-0 sm:w-44' : 'mt-auto pt-6'}>
                <div className={listView ? 'flex flex-wrap gap-2 text-sm text-muted-foreground sm:flex-col' : 'flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4 text-sm text-muted-foreground'}>
                  {hasFileData && <span className="inline-flex items-center gap-1.5"><FileText aria-hidden="true" className="h-3.5 w-3.5" />{fileCounts.get(collection.id) || 0} {fileCounts.get(collection.id) === 1 ? 'document' : 'documents'}</span>}
                  <span>Created <time dateTime={collection.createdAt}>{formatDate(collection.createdAt)}</time></span>
                </div>
              </div>
              </Link>
              {(canManageCollections || collectionLocked(collection.id)) && <div className={`flex flex-wrap items-center gap-2 border-t border-border px-5 py-3 sm:px-6 ${listView ? 'lg:border-l lg:border-t-0 lg:px-4' : ''}`}>
                {canManageCollections && !collectionLocked(collection.id) && <CreateCollectionDialog collections={collections} collection={collection} onSave={saveCollection} />}
                {collectionDeletionAction(collection)}
              </div>}
            </Card>
          ))}
        </div> : collections.length > 0 && <Card className="flex flex-col items-center px-5 py-14 text-center">
          <Search aria-hidden="true" className="mb-4 h-8 w-8 text-muted-foreground" />
          <h3 className="text-base font-semibold">No collections found</h3>
          <p className="mt-2 text-sm text-muted-foreground">Try another name or description.</p>
          <Button type="button" variant="outline" className="mt-5" onClick={() => setSearch('')}>Clear search</Button>
        </Card>)}
        <Card as="section" hidden={!!collectionState || collections.length > 0} aria-labelledby="empty-collections-heading" className="px-5 py-14 text-center">
          <FolderOpen aria-hidden="true" className="mx-auto mb-4 h-8 w-8 text-primary" />
          <h3 id="empty-collections-heading" className="text-base font-semibold">No collections yet</h3>
          {canManageCollections && <>
            <p className="mt-2 text-sm text-muted-foreground">Create a collection to start organizing your documents.</p>
            <div className="mt-5">
              <CreateCollectionDialog collections={collections} onCreate={createCollection} triggerLabel="Create your first collection"
                onCloseAutoFocus={(event) => {
                  if (!collections.length) return;
                  event.preventDefault();
                  heading.current?.focus();
                }} />
            </div>
          </>}
        </Card>
      </section>
      {hasFileData && <KnowledgeFilesPreview accountId={account.id} files={files} collections={collections}
        indexingFor={indexingFor} publicationFor={publicationFor} onDeleteFile={requestFileDeletion} />}
      {deleteDialog}
      {collectionDeleteDialog}
    </div>
  );
}

export default function KnowledgeBase() {
  const { user } = useAuth();
  const workspace = useWorkspace();
  if (workspace.loading) return <div className="mx-auto max-w-[1480px] px-5 py-7 sm:px-8 sm:py-9 xl:px-12"><Skeleton className="h-4 w-44" /><Skeleton className="mt-3 h-8 w-64" /><Skeleton className="mb-8 mt-3 h-4 w-96 max-w-full" /><SkeletonCardGrid label="Loading knowledge base…" /></div>;
  if (workspace.error) return null; // The shared shell provides the access error and retry.
  if (workspace.account?.type !== 'ENTERPRISE') return <Navigate to="/v2/chooseWorkspace" replace />;
  return <KnowledgeBaseWorkspace key={`${user?.uid}:${workspace.account.id}`} account={workspace.account} />;
}
